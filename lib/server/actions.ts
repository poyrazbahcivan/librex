"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "./db";
import { requireUser, AuthError } from "./auth";
import { rateLimit } from "./rate-limit";
import { fieldErrors, page, rating, shortText, status, workId, type ActionState } from "./validate";
import { MOODS, PACES, SPICE, WARNING_SEVERITIES } from "@/lib/moods";
import { slugify } from "@/lib/text";

const now = () => Math.floor(Date.now() / 1000);

async function guard<T>(fn: () => Promise<T> | T): Promise<T | ActionState> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) return { error: "Sign in to do that." };
    if (e instanceof z.ZodError) return fieldErrors(e);
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
}
class UserError extends Error {}

function bookPages(id: string): number {
  const p = db.prepare("SELECT pages FROM works WHERE id = ?").pluck().get(id) as number | null | undefined;
  if (p === undefined) throw new UserError("Unknown book.");
  return p ?? 0;
}

async function writeLimit(userId: number) {
  if (!rateLimit(`write:${userId}`, 240, 60_000).ok) throw new UserError("Slow down a little and try again.");
}

// ---------- reading status, progress, ratings ----------

export async function setStatus(id: string, s: string): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    await writeLimit(u.id);
    const w = workId.parse(id);
    const st = status.parse(s);
    const pages = bookPages(w);
    const t = now();
    db.prepare(
      `INSERT INTO reading (user_id, work_id, status, progress, started_at, finished_at, updated_at)
       VALUES (@u, @w, @st, @prog, @start, @fin, @t)
       ON CONFLICT (user_id, work_id) DO UPDATE SET
         status = @st,
         progress = CASE WHEN @st = 'read' THEN @pages ELSE progress END,
         started_at = CASE WHEN @st IN ('reading','read','dnf') THEN coalesce(started_at, @t) ELSE started_at END,
         finished_at = CASE WHEN @st = 'read' THEN coalesce(finished_at, @t) ELSE NULL END,
         updated_at = @t`
    ).run({
      u: u.id, w, st, pages, t,
      prog: st === "read" ? pages : 0,
      start: st === "want" ? null : t,
      fin: st === "read" ? t : null,
    });
    revalidatePath(`/books/${w}`);
    revalidatePath("/library");
    return { ok: true };
  }) as Promise<ActionState>;
}

export async function removeFromLibrary(id: string): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    const w = workId.parse(id);
    db.prepare("DELETE FROM reading WHERE user_id = ? AND work_id = ?").run(u.id, w);
    revalidatePath(`/books/${w}`);
    revalidatePath("/library");
    return { ok: true };
  }) as Promise<ActionState>;
}

export async function setProgress(id: string, p: number): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    await writeLimit(u.id);
    const w = workId.parse(id);
    const total = bookPages(w) || 10000;
    const pg = Math.min(page.parse(p), total);
    const t = now();
    db.transaction(() => {
      db.prepare(
        `INSERT INTO reading (user_id, work_id, status, progress, started_at, updated_at) VALUES (?, ?, 'reading', ?, ?, ?)
         ON CONFLICT (user_id, work_id) DO UPDATE SET progress = excluded.progress,
           status = CASE WHEN status IN ('want') THEN 'reading' ELSE status END,
           started_at = coalesce(started_at, excluded.started_at), updated_at = excluded.updated_at`
      ).run(u.id, w, pg, t, t);
      // One journal row per 10 minutes per book: dragging the dot does not spam the history.
      const last = db.prepare("SELECT id, created_at FROM progress_log WHERE user_id = ? AND work_id = ? ORDER BY created_at DESC LIMIT 1").get(u.id, w) as
        | { id: number; created_at: number }
        | undefined;
      if (last && t - last.created_at < 600) db.prepare("UPDATE progress_log SET page = ?, created_at = ? WHERE id = ?").run(pg, t, last.id);
      else db.prepare("INSERT INTO progress_log (user_id, work_id, page, created_at) VALUES (?, ?, ?, ?)").run(u.id, w, pg, t);
    })();
    revalidatePath(`/books/${w}`);
    return { ok: true };
  }) as Promise<ActionState>;
}

export async function logSession(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    await writeLimit(u.id);
    const w = workId.parse(form.get("work_id"));
    const pg = page.parse(form.get("page"));
    const note = shortText(1000).parse(form.get("note") ?? "");
    await setProgress(w, pg);
    const last = db.prepare("SELECT id FROM progress_log WHERE user_id = ? AND work_id = ? ORDER BY created_at DESC LIMIT 1").pluck().get(u.id, w);
    if (note && last) db.prepare("UPDATE progress_log SET note = ? WHERE id = ?").run(note, last);
    revalidatePath(`/books/${w}`);
    return { ok: true, message: `Logged page ${pg}.` };
  }) as Promise<ActionState>;
}

export async function rate(id: string, r: number | null): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    const w = workId.parse(id);
    const val = r === null ? null : rating.parse(r);
    const exists = db.prepare("SELECT 1 FROM reading WHERE user_id = ? AND work_id = ?").get(u.id, w);
    if (!exists) await setStatus(w, "read");
    db.prepare("UPDATE reading SET rating = ?, updated_at = ? WHERE user_id = ? AND work_id = ?").run(val, now(), u.id, w);
    revalidatePath(`/books/${w}`);
    return { ok: true };
  }) as Promise<ActionState>;
}

/** The finish flow (the "reflection room"): rating, moods, pace and a short reflection in one step. */
export async function finishBook(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    await writeLimit(u.id);
    const data = z
      .object({
        work_id: workId,
        outcome: z.enum(["read", "dnf"]),
        rating: z.union([z.literal(""), rating]).optional(),
        pace: z.union([z.literal(""), z.enum(PACES)]).optional(),
        reflection: shortText(2000).optional(),
        stop_page: z.union([z.literal(""), page]).optional(),
      })
      .parse(Object.fromEntries(form));
    const moods = form.getAll("mood").map(String).filter((m) => (MOODS as readonly string[]).includes(m)).slice(0, 3);
    const pages = bookPages(data.work_id);
    const t = now();
    db.transaction(() => {
      const prog = data.outcome === "read" ? pages : Number(data.stop_page || 0);
      db.prepare(
        `INSERT INTO reading (user_id, work_id, status, rating, progress, started_at, finished_at, reflection, updated_at)
         VALUES (@u, @w, @st, @r, @prog, @t, @fin, @refl, @t)
         ON CONFLICT (user_id, work_id) DO UPDATE SET status = @st, rating = @r, progress = @prog,
           started_at = coalesce(started_at, @t), finished_at = @fin, reflection = @refl, updated_at = @t`
      ).run({
        u: u.id, w: data.work_id, st: data.outcome, r: data.rating ? Number(data.rating) : null, prog,
        t, fin: data.outcome === "read" ? t : null, refl: data.reflection || null,
      });
      db.prepare("DELETE FROM tag_votes WHERE user_id = ? AND work_id = ? AND kind IN ('mood','pace')").run(u.id, data.work_id);
      const ins = db.prepare("INSERT OR IGNORE INTO tag_votes (user_id, work_id, kind, value) VALUES (?, ?, ?, ?)");
      for (const m of moods) ins.run(u.id, data.work_id, "mood", m);
      if (data.pace) ins.run(u.id, data.work_id, "pace", data.pace);
    })();
    revalidatePath(`/books/${data.work_id}`);
    revalidatePath("/library");
    return { ok: true, message: data.outcome === "read" ? "Finished. Added to your year." : "Marked as did not finish." };
  }) as Promise<ActionState>;
}

export async function saveReview(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    await writeLimit(u.id);
    const w = workId.parse(form.get("work_id"));
    const text = shortText(10000).parse(form.get("review") ?? "");
    const spoiler = form.get("spoiler") === "on" ? 1 : 0;
    const exists = db.prepare("SELECT 1 FROM reading WHERE user_id = ? AND work_id = ?").get(u.id, w);
    if (!exists) await setStatus(w, "read");
    db.prepare("UPDATE reading SET review = ?, review_spoiler = ?, updated_at = ? WHERE user_id = ? AND work_id = ?").run(text || null, spoiler, now(), u.id, w);
    revalidatePath(`/books/${w}`);
    return { ok: true, message: text ? "Review saved." : "Review removed." };
  }) as Promise<ActionState>;
}

// ---------- community tags ----------

export async function toggleTag(id: string, kind: "mood" | "pace" | "spice", value: string): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    await writeLimit(u.id);
    const w = workId.parse(id);
    const allowed: readonly string[] = kind === "mood" ? MOODS : kind === "pace" ? PACES : SPICE;
    if (!allowed.includes(value)) throw new UserError("Unknown tag.");
    const had = db.prepare("SELECT 1 FROM tag_votes WHERE user_id = ? AND work_id = ? AND kind = ? AND value = ?").get(u.id, w, kind, value);
    db.transaction(() => {
      if (kind !== "mood") db.prepare("DELETE FROM tag_votes WHERE user_id = ? AND work_id = ? AND kind = ?").run(u.id, w, kind);
      if (had) db.prepare("DELETE FROM tag_votes WHERE user_id = ? AND work_id = ? AND kind = ? AND value = ?").run(u.id, w, kind, value);
      else {
        const count = db.prepare("SELECT count(*) FROM tag_votes WHERE user_id = ? AND work_id = ? AND kind = 'mood'").pluck().get(u.id, w) as number;
        if (kind === "mood" && count >= 3) throw new UserError("Pick up to three moods.");
        db.prepare("INSERT INTO tag_votes (user_id, work_id, kind, value) VALUES (?, ?, ?, ?)").run(u.id, w, kind, value);
      }
    })();
    revalidatePath(`/books/${w}`);
    return { ok: true };
  }) as Promise<ActionState>;
}

export async function reportWarning(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    await writeLimit(u.id);
    const w = workId.parse(form.get("work_id"));
    const warning = z.string().trim().toLowerCase().min(2, "Name the warning.").max(40).regex(/^[a-z' -]+$/, "Letters only.").parse(form.get("warning"));
    const severity = z.enum(WARNING_SEVERITIES).parse(form.get("severity"));
    db.prepare(
      "INSERT INTO content_warnings (user_id, work_id, warning, severity) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, work_id, warning) DO UPDATE SET severity = excluded.severity"
    ).run(u.id, w, warning, severity);
    revalidatePath(`/books/${w}`);
    return { ok: true, message: "Thanks. Warning added." };
  }) as Promise<ActionState>;
}

// ---------- highlights ----------

export async function addHighlight(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    await writeLimit(u.id);
    const w = workId.parse(form.get("work_id"));
    const body = shortText(1200).min(3, "Paste the passage.").parse(form.get("body"));
    const note = shortText(1000).parse(form.get("note") ?? "");
    const pg = form.get("page") ? page.parse(form.get("page")) : null;
    const isPublic = form.get("private") === "on" ? 0 : 1;
    db.prepare("INSERT INTO highlights (user_id, work_id, page, body, note, is_public) VALUES (?, ?, ?, ?, ?, ?)").run(u.id, w, pg, body, note || null, isPublic);
    revalidatePath(`/books/${w}`);
    return { ok: true, message: "Highlight saved." };
  }) as Promise<ActionState>;
}

export async function toggleHighlightSave(hid: number, w: string): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    const had = db.prepare("SELECT 1 FROM highlight_saves WHERE user_id = ? AND highlight_id = ?").get(u.id, hid);
    if (had) db.prepare("DELETE FROM highlight_saves WHERE user_id = ? AND highlight_id = ?").run(u.id, hid);
    else db.prepare("INSERT OR IGNORE INTO highlight_saves (user_id, highlight_id) SELECT ?, h.id FROM highlights h JOIN users author ON author.id=h.user_id WHERE h.id = ? AND h.work_id = ? AND (author.id = ? OR (h.is_public = 1 AND author.is_private = 0 AND author.is_demo = 0))").run(u.id, hid, workId.parse(w), u.id);
    revalidatePath(`/books/${workId.parse(w)}`);
    return { ok: true };
  }) as Promise<ActionState>;
}

export async function deleteHighlight(hid: number, w: string): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    db.prepare("DELETE FROM highlights WHERE id = ? AND user_id = ?").run(hid, u.id);
    revalidatePath(`/books/${workId.parse(w)}`);
    return { ok: true };
  }) as Promise<ActionState>;
}

// ---------- page-gated discussion ----------

export async function addPost(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    await writeLimit(u.id);
    const w = workId.parse(form.get("work_id"));
    const body = shortText(4000).min(2, "Write something first.").parse(form.get("body"));
    const total = bookPages(w) || 20000;
    const pg = form.get("page") === "" || form.get("page") === null ? null : Math.min(page.parse(form.get("page")), total);
    const clubId = form.get("club_id") ? z.coerce.number().int().parse(form.get("club_id")) : null;
    if (clubId) {
      const member = db.prepare("SELECT 1 FROM club_members WHERE club_id = ? AND user_id = ?").get(clubId, u.id);
      if (!member) throw new UserError("Join the club to post.");
    }
    db.prepare("INSERT INTO posts (user_id, work_id, club_id, page, body, is_spoiler) VALUES (?, ?, ?, ?, ?, ?)").run(
      u.id, w, clubId, pg, body, form.get("spoiler") === "on" ? 1 : 0
    );
    revalidatePath(`/books/${w}`);
    if (clubId) revalidatePath("/clubs", "layout");
    return { ok: true, message: pg !== null ? `Posted at page ${pg}. Readers see it once they pass that page.` : "Posted." };
  }) as Promise<ActionState>;
}

export async function deletePost(id: number, w: string): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    db.prepare("DELETE FROM posts WHERE id = ? AND user_id = ?").run(id, u.id);
    revalidatePath(`/books/${workId.parse(w)}`);
    return { ok: true };
  }) as Promise<ActionState>;
}

// ---------- shelves and goals ----------

export async function toggleShelf(shelfId: number, id: string): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    const w = workId.parse(id);
    const own = db.prepare("SELECT 1 FROM shelves WHERE id = ? AND user_id = ?").get(shelfId, u.id);
    if (!own) throw new UserError("Unknown shelf.");
    const had = db.prepare("SELECT 1 FROM shelf_items WHERE shelf_id = ? AND work_id = ?").get(shelfId, w);
    if (had) db.prepare("DELETE FROM shelf_items WHERE shelf_id = ? AND work_id = ?").run(shelfId, w);
    else db.prepare("INSERT INTO shelf_items (shelf_id, work_id) VALUES (?, ?)").run(shelfId, w);
    revalidatePath(`/books/${w}`);
    revalidatePath("/library");
    return { ok: true };
  }) as Promise<ActionState>;
}

export async function createShelf(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    const name = shortText(40).min(1, "Name the shelf.").parse(form.get("name"));
    const slug = slugify(name) || "shelf";
    const count = db.prepare("SELECT count(*) FROM shelves WHERE user_id = ?").pluck().get(u.id) as number;
    if (count >= 100) throw new UserError("You have 100 shelves. Remove one first.");
    const r = db.prepare("INSERT OR IGNORE INTO shelves (user_id, name, slug) VALUES (?, ?, ?)").run(u.id, name, slug);
    if (!r.changes) throw new UserError("You already have a shelf with that name.");
    const w = form.get("work_id");
    if (typeof w === "string" && w) db.prepare("INSERT OR IGNORE INTO shelf_items (shelf_id, work_id) VALUES (?, ?)").run(r.lastInsertRowid, workId.parse(w));
    revalidatePath("/library");
    if (typeof w === "string" && w) revalidatePath(`/books/${w}`);
    return { ok: true, message: `Shelf "${name}" created.` };
  }) as Promise<ActionState>;
}

export async function deleteShelf(shelfId: number): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    db.prepare("DELETE FROM shelves WHERE id = ? AND user_id = ?").run(shelfId, u.id);
    revalidatePath("/library");
    return { ok: true };
  }) as Promise<ActionState>;
}

export async function setGoal(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    const d = z
      .object({
        year: z.coerce.number().int().min(2000).max(2100),
        kind: z.enum(["books", "pages"]),
        target: z.coerce.number().int().min(1, "Set a target of at least 1.").max(100000),
      })
      .parse(Object.fromEntries(form));
    db.prepare("INSERT INTO goals (user_id, year, kind, target) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, year) DO UPDATE SET kind = excluded.kind, target = excluded.target").run(
      u.id, d.year, d.kind, d.target
    );
    revalidatePath("/", "layout");
    return { ok: true, message: "Goal saved." };
  }) as Promise<ActionState>;
}

// ---------- people ----------

export async function toggleFollow(targetId: number): Promise<ActionState> {
  return guard(async () => {
    const u = await requireUser();
    if (u.id === targetId) throw new UserError("You cannot follow yourself.");
    const had = db.prepare("SELECT 1 FROM follows WHERE follower_id = ? AND followee_id = ?").get(u.id, targetId);
    if (had) db.prepare("DELETE FROM follows WHERE follower_id = ? AND followee_id = ?").run(u.id, targetId);
    else db.prepare("INSERT OR IGNORE INTO follows (follower_id, followee_id) SELECT ?, id FROM users WHERE id = ? AND is_demo = 0").run(u.id, targetId);
    revalidatePath("/u/[username]", "page");
    return { ok: true };
  }) as Promise<ActionState>;
}

export async function setBookPrivacy(id: string, hidden: boolean) {
  const user = await requireUser();
  db.prepare("UPDATE reading SET is_private = ? WHERE user_id = ? AND work_id = ?")
    .run(Number(z.boolean().parse(hidden)), user.id, workId.parse(id));
  revalidatePath("/", "layout");
}
