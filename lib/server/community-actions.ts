"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "./db";
import { requireUser, AuthError } from "./auth";
import { rateLimit } from "./rate-limit";
import { fieldErrors, page, shortText, workId, type ActionState } from "./validate";
import { ensureWork } from "./openlibrary";
import { slugify } from "@/lib/text";
import { token } from "./crypto";

class UserError extends Error {}
async function guard(fn: () => Promise<ActionState>): Promise<ActionState> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) return { error: "Sign in to do that." };
    if (e instanceof z.ZodError) return fieldErrors(e);
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
}
async function writer() {
  const u = await requireUser();
  if (!rateLimit(`cw:${u.id}`, 60, 60_000).ok) throw new UserError("Slow down a little and try again.");
  return u;
}
async function book(id: unknown) {
  const w = workId.parse(id);
  if (!(await ensureWork(w))) throw new UserError("That book could not be found.");
  return w;
}
const uniqueSlug = (table: "lists" | "clubs", base: string) => {
  const s = slugify(base) || "untitled";
  const taken = db.prepare(`SELECT 1 FROM ${table} WHERE slug = ?`).get(s);
  return taken ? `${s}-${token(3).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 4)}` : s;
};

// ---------- lists and prompts ----------

export async function createList(_: ActionState, form: FormData): Promise<ActionState> {
  let slug = "";
  const r = await guard(async () => {
    const u = await writer();
    const d = z
      .object({
        kind: z.enum(["list", "prompt"]),
        title: shortText(90).min(4, "Give it a title of at least 4 characters."),
        description: shortText(600).optional().default(""),
      })
      .parse(Object.fromEntries(form));
    slug = uniqueSlug("lists", d.title);
    db.prepare("INSERT INTO lists (user_id, kind, title, slug, description) VALUES (?, ?, ?, ?, ?)").run(u.id, d.kind, d.title, slug, d.description);
    return { ok: true };
  });
  if (r.ok) redirect(`/lists/${slug}`);
  return r;
}

export async function addToList(listId: number, w: string, note = ""): Promise<ActionState> {
  return guard(async () => {
    const u = await writer();
    const list = db.prepare("SELECT id, user_id, kind, slug FROM lists WHERE id = ?").get(listId) as { id: number; user_id: number; kind: string; slug: string } | undefined;
    if (!list) throw new UserError("Unknown list.");
    if (list.kind === "list" && list.user_id !== u.id) throw new UserError("Only the list's author can add to a list. Prompts are open to everyone.");
    const id = await book(w);
    const n = db.prepare("SELECT count(*) FROM list_entries WHERE list_id = ?").pluck().get(listId) as number;
    if (n >= 500) throw new UserError("This list is full.");
    const r = db.prepare("INSERT OR IGNORE INTO list_entries (list_id, work_id, added_by, note) VALUES (?, ?, ?, ?)").run(listId, id, u.id, shortText(280).parse(note) || null);
    if (!r.changes) throw new UserError("That book is already here.");
    db.prepare("INSERT OR IGNORE INTO list_votes (user_id, list_id, work_id) VALUES (?, ?, ?)").run(u.id, listId, id);
    revalidatePath(`/lists/${list.slug}`);
    return { ok: true, message: "Added." };
  });
}

export async function toggleListVote(listId: number, w: string): Promise<ActionState> {
  return guard(async () => {
    const u = await writer();
    const id = workId.parse(w);
    const had = db.prepare("SELECT 1 FROM list_votes WHERE user_id = ? AND list_id = ? AND work_id = ?").get(u.id, listId, id);
    if (had) db.prepare("DELETE FROM list_votes WHERE user_id = ? AND list_id = ? AND work_id = ?").run(u.id, listId, id);
    else db.prepare("INSERT OR IGNORE INTO list_votes (user_id, list_id, work_id) SELECT ?, list_id, work_id FROM list_entries WHERE list_id = ? AND work_id = ?").run(u.id, listId, id);
    const slug = db.prepare("SELECT slug FROM lists WHERE id = ?").pluck().get(listId) as string;
    revalidatePath(`/lists/${slug}`);
    return { ok: true };
  });
}

export async function removeFromList(listId: number, w: string): Promise<ActionState> {
  return guard(async () => {
    const u = await writer();
    const list = db.prepare("SELECT user_id, slug FROM lists WHERE id = ?").get(listId) as { user_id: number; slug: string } | undefined;
    if (!list) throw new UserError("Unknown list.");
    db.prepare("DELETE FROM list_entries WHERE list_id = ? AND work_id = ? AND (added_by = ? OR ? = ?)").run(listId, workId.parse(w), u.id, list.user_id, u.id);
    revalidatePath(`/lists/${list.slug}`);
    return { ok: true };
  });
}

// ---------- clubs ----------

export async function createClub(_: ActionState, form: FormData): Promise<ActionState> {
  let slug = "";
  const r = await guard(async () => {
    const u = await writer();
    const d = z
      .object({
        name: shortText(60).min(3, "Name the club (3 characters or more)."),
        description: shortText(600).optional().default(""),
        work_id: z.string().optional(),
        private: z.string().optional(),
      })
      .parse(Object.fromEntries(form));
    const w = d.work_id ? await book(d.work_id) : null;
    slug = uniqueSlug("clubs", d.name);
    db.transaction(() => {
      const id = db.prepare("INSERT INTO clubs (slug, name, description, owner_id, work_id, is_private) VALUES (?, ?, ?, ?, ?, ?)").run(slug, d.name, d.description, u.id, w, d.private === "on" ? 1 : 0).lastInsertRowid;
      db.prepare("INSERT INTO club_members (club_id, user_id) VALUES (?, ?)").run(id, u.id);
    })();
    return { ok: true };
  });
  if (r.ok) redirect(`/clubs/${slug}`);
  return r;
}

export async function joinClub(clubId: number, join: boolean): Promise<ActionState> {
  return guard(async () => {
    const u = await writer();
    const c = db.prepare("SELECT slug, owner_id, work_id FROM clubs WHERE id = ?").get(clubId) as { slug: string; owner_id: number; work_id: string | null } | undefined;
    if (!c) throw new UserError("Unknown club.");
    if (join) {
      db.prepare("INSERT OR IGNORE INTO club_members (club_id, user_id) VALUES (?, ?)").run(clubId, u.id);
      // Joining puts the club's book on your line so your progress shows up for the club.
      if (c.work_id) db.prepare("INSERT OR IGNORE INTO reading (user_id, work_id, status) VALUES (?, ?, 'want')").run(u.id, c.work_id);
    } else {
      if (c.owner_id === u.id) throw new UserError("The organiser cannot leave. Delete the club instead.");
      db.prepare("DELETE FROM club_members WHERE club_id = ? AND user_id = ?").run(clubId, u.id);
    }
    revalidatePath(`/clubs/${c.slug}`);
    return { ok: true };
  });
}

export async function setClubBook(clubId: number, w: string): Promise<ActionState> {
  return guard(async () => {
    const u = await writer();
    const id = await book(w);
    const c = db.prepare("SELECT slug FROM clubs WHERE id = ? AND owner_id = ?").get(clubId, u.id) as { slug: string } | undefined;
    if (!c) throw new UserError("Only the organiser can change the book.");
    db.transaction(() => {
      db.prepare("UPDATE clubs SET work_id = ? WHERE id = ?").run(id, clubId);
      db.prepare("DELETE FROM club_schedule WHERE club_id = ?").run(clubId);
    })();
    revalidatePath(`/clubs/${c.slug}`);
    return { ok: true, message: "Book set. Add checkpoints next." };
  });
}

export async function addCheckpoint(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await writer();
    const d = z
      .object({ club_id: z.coerce.number().int(), until_page: page, due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.") })
      .parse(Object.fromEntries(form));
    const c = db.prepare("SELECT slug FROM clubs WHERE id = ? AND owner_id = ?").get(d.club_id, u.id) as { slug: string } | undefined;
    if (!c) throw new UserError("Only the organiser can edit the schedule.");
    const seq = (db.prepare("SELECT coalesce(max(seq), 0) + 1 FROM club_schedule WHERE club_id = ?").pluck().get(d.club_id) as number);
    if (seq > 40) throw new UserError("That is a lot of checkpoints. Keep it under 40.");
    db.prepare("INSERT INTO club_schedule (club_id, seq, until_page, due_date) VALUES (?, ?, ?, ?)").run(d.club_id, seq, d.until_page, d.due_date);
    revalidatePath(`/clubs/${c.slug}`);
    return { ok: true, message: "Checkpoint added." };
  });
}

export async function removeCheckpoint(clubId: number, seq: number): Promise<ActionState> {
  return guard(async () => {
    const u = await writer();
    const c = db.prepare("SELECT slug FROM clubs WHERE id = ? AND owner_id = ?").get(clubId, u.id) as { slug: string } | undefined;
    if (!c) throw new UserError("Only the organiser can edit the schedule.");
    db.prepare("DELETE FROM club_schedule WHERE club_id = ? AND seq = ?").run(clubId, seq);
    revalidatePath(`/clubs/${c.slug}`);
    return { ok: true };
  });
}

export async function deleteClub(clubId: number): Promise<ActionState> {
  const r = await guard(async () => {
    const u = await writer();
    const n = db.prepare("DELETE FROM clubs WHERE id = ? AND owner_id = ?").run(clubId, u.id).changes;
    if (!n) throw new UserError("Only the organiser can delete the club.");
    return { ok: true };
  });
  if (r.ok) redirect("/clubs");
  return r;
}

// ---------- swap shelf ----------

export async function offerSwap(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await writer();
    if (u.is_demo) throw new UserError("Create an account to offer real books. Demo libraries are deleted after a day.");
    const d = z
      .object({
        work_id: z.string().min(1, "Pick a book."),
        condition: z.enum(["like new", "good", "worn"]),
        format: z.enum(["paperback", "hardcover", "other"]),
        region: shortText(60).min(2, "Say roughly where the book is, so people know if a swap is practical."),
        note: shortText(400).optional().default(""),
      })
      .parse(Object.fromEntries(form));
    const id = await book(d.work_id);
    const open = db.prepare("SELECT count(*) FROM swap_offers WHERE user_id = ? AND state = 'open'").pluck().get(u.id) as number;
    if (open >= 50) throw new UserError("You have 50 open offers. Close some first.");
    db.prepare("INSERT INTO swap_offers (user_id, work_id, condition, format, region, note) VALUES (?, ?, ?, ?, ?, ?)").run(u.id, id, d.condition, d.format, d.region, d.note);
    revalidatePath("/swap");
    return { ok: true, message: "Your copy is on the swap shelf." };
  });
}

export async function requestSwap(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await writer();
    if (u.is_demo) throw new UserError("Create an account to request books.");
    const offerId = z.coerce.number().int().parse(form.get("offer_id"));
    const message = shortText(800).min(5, "Say hello and how you would like to swap.").parse(form.get("message"));
    const offer = db.prepare("SELECT user_id, state FROM swap_offers WHERE id = ?").get(offerId) as { user_id: number; state: string } | undefined;
    if (!offer || offer.state !== "open") throw new UserError("That copy is no longer available.");
    if (offer.user_id === u.id) throw new UserError("That is your own copy.");
    db.transaction(() => {
      const r = db.prepare("INSERT INTO swap_requests (offer_id, requester_id) VALUES (?, ?) ON CONFLICT (offer_id, requester_id) DO UPDATE SET state = 'pending' RETURNING id").get(offerId, u.id) as { id: number };
      db.prepare("INSERT INTO swap_messages (request_id, user_id, body) VALUES (?, ?, ?)").run(r.id, u.id, message);
    })();
    revalidatePath(`/swap/${offerId}`);
    return { ok: true, message: "Request sent. The owner will reply here." };
  });
}

export async function swapMessage(_: ActionState, form: FormData): Promise<ActionState> {
  return guard(async () => {
    const u = await writer();
    const requestId = z.coerce.number().int().parse(form.get("request_id"));
    const body = shortText(800).min(1, "Write a message.").parse(form.get("body"));
    const r = db
      .prepare("SELECT r.id, r.offer_id, r.requester_id, o.user_id AS owner_id FROM swap_requests r JOIN swap_offers o ON o.id = r.offer_id WHERE r.id = ?")
      .get(requestId) as { id: number; offer_id: number; requester_id: number; owner_id: number } | undefined;
    if (!r || (u.id !== r.requester_id && u.id !== r.owner_id)) throw new UserError("You are not part of this swap.");
    db.prepare("INSERT INTO swap_messages (request_id, user_id, body) VALUES (?, ?, ?)").run(requestId, u.id, body);
    revalidatePath(`/swap/${r.offer_id}`);
    return { ok: true };
  });
}

export async function decideSwap(requestId: number, decision: "accepted" | "declined" | "withdrawn"): Promise<ActionState> {
  return guard(async () => {
    const u = await writer();
    const r = db
      .prepare("SELECT r.offer_id, r.requester_id, o.user_id AS owner_id FROM swap_requests r JOIN swap_offers o ON o.id = r.offer_id WHERE r.id = ?")
      .get(requestId) as { offer_id: number; requester_id: number; owner_id: number } | undefined;
    if (!r) throw new UserError("Unknown request.");
    const allowed = decision === "withdrawn" ? u.id === r.requester_id : u.id === r.owner_id;
    if (!allowed) throw new UserError("You cannot do that.");
    db.transaction(() => {
      db.prepare("UPDATE swap_requests SET state = ? WHERE id = ?").run(decision, requestId);
      if (decision === "accepted") db.prepare("UPDATE swap_offers SET state = 'promised' WHERE id = ?").run(r.offer_id);
    })();
    revalidatePath(`/swap/${r.offer_id}`);
    return { ok: true };
  });
}

export async function setOfferState(offerId: number, state: "open" | "gone"): Promise<ActionState> {
  return guard(async () => {
    const u = await writer();
    const n = db.prepare("UPDATE swap_offers SET state = ? WHERE id = ? AND user_id = ?").run(state, offerId, u.id).changes;
    if (!n) throw new UserError("Only the owner can change this copy.");
    revalidatePath(`/swap/${offerId}`);
    revalidatePath("/swap");
    return { ok: true };
  });
}
