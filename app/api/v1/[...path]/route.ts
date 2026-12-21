import { z } from "zod";
import { db } from "@/lib/server/db";
import { ApiError, apiError, json, keyUser, limit, preflight } from "@/lib/server/api";
import {
  bookByIsbn, communityRating, getBook, goalFor, library, readerCounts, searchBooks, similarBooks, tagTally, userByName, warningTally,
} from "@/lib/server/queries";
import { importByIsbn } from "@/lib/server/openlibrary";
import { exportUser } from "@/lib/server/export";
import { STATUS_LABEL } from "@/lib/types";
import { displayPayload } from "@/lib/display";

// The public REST API. Spec: /api/v1/openapi.json, docs: /developers.
type Ctx = { req: Request; url: URL; parts: string[]; auth: { userId: number; keyId: number } | null; body: () => Promise<unknown> };

const book = (id: string) => {
  const b = /^OL\d{1,10}W$/.test(id) ? getBook(id) : null;
  if (!b) throw new ApiError(404, "not_found", "No book with that id.");
  return b;
};
const bookJson = (b: NonNullable<ReturnType<typeof getBook>>) => ({
  id: b.id,
  title: b.title,
  subtitle: b.subtitle,
  authors: b.author_list.map((a) => a.name),
  first_published: b.first_year,
  pages: b.pages,
  genres: b.genres,
  cover_url: b.cover_id ? `/covers/${b.cover_id}-M.jpg` : null,
  open_library: { url: `https://openlibrary.org/works/${b.id}`, rating: b.ol_rating_avg, ratings: b.ol_rating_count, readers: b.ol_readers },
  url: `/books/${b.id}`,
});
const me = (c: Ctx) => {
  if (!c.auth) throw new ApiError(401, "auth_required", "This endpoint needs an API key: Authorization: Bearer lx_...");
  return c.auth.userId;
};
const publicUser = (name: string) => {
  const u = userByName(name);
  if (!u || u.is_private || u.is_demo) throw new ApiError(404, "not_found", "No public reader with that name.");
  return u;
};

const progressShape = (r: { id: string; title: string; authors: string; pages: number | null; progress: number; cover_id: number | null; status: string; rating: number | null; started_at: number | null; finished_at: number | null }) => ({
  id: r.id, title: r.title, authors: r.authors, status: r.status, rating: r.rating, page: r.progress, pages: r.pages,
  percent: r.pages ? Math.round((r.progress / r.pages) * 1000) / 10 : null,
  started_at: r.started_at ? new Date(r.started_at * 1000).toISOString() : null,
  finished_at: r.finished_at ? new Date(r.finished_at * 1000).toISOString() : null,
  cover_url: r.cover_id ? `/covers/${r.cover_id}-M.jpg` : null,
});

const routes: [string, RegExp, (c: Ctx, m: RegExpExecArray) => Promise<unknown> | unknown][] = [
  ["GET", /^search$/, ({ url }) => {
    const q = (url.searchParams.get("q") ?? "").slice(0, 200);
    if (!q.trim()) throw new ApiError(400, "missing_q", "Pass a search term as ?q=");
    const lim = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 20));
    const r = searchBooks(q, lim);
    return { total: r.total, took_ms: Math.round(r.ms * 10) / 10, results: r.results.map((b) => ({ id: b.id, title: b.title, authors: b.authors, first_published: b.first_year, pages: b.pages, cover_url: b.cover_id ? `/covers/${b.cover_id}-M.jpg` : null })) };
  }],
  ["GET", /^books\/(OL\d+W)$/, (_, m) => {
    const b = book(m[1]);
    const rating = communityRating(b.id);
    return {
      ...bookJson(b),
      description: b.description,
      librex: {
        rating: rating.avg ? Math.round(rating.avg * 100) / 100 : null,
        ratings: rating.count,
        readers: Object.fromEntries(readerCounts(b.id).map((r) => [r.status, r.n])),
        moods: tagTally(b.id, "mood"),
        pace: tagTally(b.id, "pace"),
        content_warnings: warningTally(b.id),
      },
    };
  }],
  ["GET", /^books\/(OL\d+W)\/similar$/, (_, m) => ({ results: similarBooks(book(m[1]).id, 12).map((s) => ({ id: s.id, title: s.title, authors: s.authors, score: Math.round(s.score * 1000) / 1000 })) })],
  ["GET", /^isbn\/([0-9Xx-]{10,17})$/, async (_, m) => {
    const id = bookByIsbn(m[1]) ?? (await importByIsbn(m[1]));
    if (!id) throw new ApiError(404, "not_found", "No book with that ISBN on Librex or Open Library.");
    return bookJson(book(id));
  }],
  ["GET", /^users\/([A-Za-z0-9_]{3,24})$/, (_, m) => {
    const u = publicUser(m[1]);
    const counts = db.prepare("SELECT status, count(*) n FROM public_reading WHERE user_id = ? GROUP BY status").all(u.id) as { status: string; n: number }[];
    return { username: u.username, name: u.display_name, bio: u.bio, joined: new Date(u.created_at * 1000).toISOString(), counts: Object.fromEntries(counts.map((c) => [c.status, c.n])) };
  }],
  ["GET", /^users\/([A-Za-z0-9_]{3,24})\/reading$/, (_, m) => {
    const u = publicUser(m[1]);
    return { username: u.username, reading: library(u.id, "reading", undefined, true).map(progressShape) };
  }],
  ["GET", /^me$/, (c) => {
    const id = me(c);
    const u = db.prepare("SELECT username, display_name AS name, bio, is_private FROM users WHERE id = ?").get(id);
    return u;
  }],
  // Compact, ASCII-only payload for microcontrollers (see hardware/librex-eink).
  ["GET", /^me\/display$/, (c) => {
    const id = me(c);
    const u = db.prepare("SELECT display_name FROM users WHERE id = ?").get(id) as { display_name: string };
    const now = new Date();
    const g = goalFor(id, now.getUTCFullYear());
    return displayPayload(u.display_name, library(id, "reading"), g.goal, g.done, now);
  }],
  ["GET", /^me\/library$/, (c) => {
    const id = me(c);
    const s = c.url.searchParams.get("status");
    if (s && !(s in STATUS_LABEL)) throw new ApiError(400, "bad_status", "status must be want, reading, read or dnf.");
    return { results: library(id, (s as "want") ?? undefined).map(progressShape) };
  }],
  ["PUT", /^me\/library\/(OL\d+W)$/, async (c, m) => {
    const id = me(c);
    const b = book(m[1]);
    const d = z
      .object({
        status: z.enum(["want", "reading", "read", "dnf"]),
        rating: z.number().min(0.25).max(5).refine((n) => Number.isInteger(n * 4), "Quarter stars only.").nullable().optional(),
        page: z.number().int().min(0).max(20000).optional(),
      })
      .safeParse(await c.body());
    if (!d.success) throw new ApiError(422, "invalid", d.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
    const t = Math.floor(Date.now() / 1000);
    const page = d.data.status === "read" ? (b.pages ?? 0) : Math.min(d.data.page ?? 0, b.pages || 20000);
    db.prepare(
      `INSERT INTO reading (user_id, work_id, status, rating, progress, started_at, finished_at, updated_at) VALUES (@u, @w, @s, @r, @p, @start, @fin, @t)
       ON CONFLICT (user_id, work_id) DO UPDATE SET status = @s, rating = coalesce(@r, rating), progress = @p,
         started_at = coalesce(started_at, @start), finished_at = CASE WHEN @s = 'read' THEN coalesce(finished_at, @t) ELSE NULL END, updated_at = @t`
    ).run({ u: id, w: b.id, s: d.data.status, r: d.data.rating ?? null, p: page, start: d.data.status === "want" ? null : t, fin: d.data.status === "read" ? t : null, t });
    if (d.data.page !== undefined) db.prepare("INSERT INTO progress_log (user_id, work_id, page) VALUES (?, ?, ?)").run(id, b.id, page);
    return progressShape(library(id).find((r) => r.id === b.id)!);
  }],
  ["DELETE", /^me\/library\/(OL\d+W)$/, (c, m) => {
    const id = me(c);
    const n = db.prepare("DELETE FROM reading WHERE user_id = ? AND work_id = ?").run(id, m[1]).changes;
    if (!n) throw new ApiError(404, "not_found", "That book is not in your library.");
    return { deleted: m[1] };
  }],
  ["GET", /^me\/export$/, (c) => exportUser(me(c))],
];

async function handle(req: Request, params: Promise<{ path: string[] }>) {
  try {
    const { path } = await params;
    const url = new URL(req.url);
    const joined = path.join("/");
    const auth = keyUser(req);
    const headers = limit(req, auth?.keyId ?? null);
    const ctx: Ctx = {
      req, url, parts: path, auth,
      body: async () => {
        if (!(req.headers.get("content-type") ?? "").includes("application/json")) throw new ApiError(415, "json_required", "Send a JSON body with Content-Type: application/json.");
        try {
          return await req.json();
        } catch {
          throw new ApiError(400, "bad_json", "The request body is not valid JSON.");
        }
      },
    };
    let pathMatched = false;
    for (const [method, re, fn] of routes) {
      const m = re.exec(joined);
      if (!m) continue;
      pathMatched = true;
      if (method !== req.method) continue;
      return json(await fn(ctx, m), { headers });
    }
    throw pathMatched ? new ApiError(405, "method_not_allowed", `${req.method} is not supported here.`) : new ApiError(404, "unknown_endpoint", "No such endpoint. See /developers.");
  } catch (e) {
    const res = apiError(e);
    const extra = (e as { headers?: Record<string, string> }).headers;
    if (extra) for (const [k, v] of Object.entries(extra)) res.headers.set(k, v);
    return res;
  }
}

type P = { params: Promise<{ path: string[] }> };
export const GET = (req: Request, { params }: P) => handle(req, params);
export const PUT = (req: Request, { params }: P) => handle(req, params);
export const POST = (req: Request, { params }: P) => handle(req, params);
export const DELETE = (req: Request, { params }: P) => handle(req, params);
export const OPTIONS = () => preflight();
