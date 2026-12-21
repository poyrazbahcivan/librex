import "server-only";
import { db } from "./db";
import type { Book, BookCard, ReadingEntry, Status } from "@/lib/types";
import { MOODS, PACES } from "@/lib/moods";

const AUTHORS_SQL = `(SELECT group_concat(name, ', ') FROM (SELECT a.name FROM work_authors wa JOIN authors a ON a.id = wa.author_id WHERE wa.work_id = w.id ORDER BY wa.pos))`;
export const CARD_COLS = `w.id, w.title, ${AUTHORS_SQL} AS authors, w.cover_id, w.first_year, w.pages`;

// ---------- catalog ----------

export function getBook(id: string): Book | null {
  const w = db
    .prepare(
      `SELECT ${CARD_COLS}, w.subtitle, w.description, w.ol_rating_avg, w.ol_rating_count, w.ol_readers
       FROM works w WHERE w.id = ?`
    )
    .get(id) as (Omit<Book, "genres" | "subjects" | "author_list">) | undefined;
  if (!w) return null;
  return {
    ...w,
    genres: db.prepare("SELECT genre FROM work_genres WHERE work_id = ?").pluck().all(id) as string[],
    subjects: db.prepare("SELECT subject FROM work_subjects WHERE work_id = ? LIMIT 12").pluck().all(id) as string[],
    author_list: db
      .prepare("SELECT a.id, a.name FROM work_authors wa JOIN authors a ON a.id = wa.author_id WHERE wa.work_id = ? ORDER BY wa.pos")
      .all(id) as { id: string; name: string }[],
  };
}

export function getCards(ids: string[]): BookCard[] {
  if (!ids.length) return [];
  const rows = db
    .prepare(`SELECT ${CARD_COLS} FROM works w WHERE w.id IN (${ids.map(() => "?").join(",")})`)
    .all(...ids) as BookCard[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(id)).filter(Boolean) as BookCard[];
}

/** Turns free text into a safe FTS5 query: every term quoted, the last one prefix-matched. */
export function ftsQuery(input: string): string | null {
  const terms = input
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .split(/\s+/)
    .map((t) => t.replace(/^['-]+|['-]+$/g, ""))
    .filter((t) => t.length > 0)
    .slice(0, 8);
  if (!terms.length) return null;
  return terms.map((t, i) => `"${t.replace(/"/g, "")}"${i === terms.length - 1 && t.length >= 2 ? "*" : ""}`).join(" ");
}

export function searchBooks(q: string, limit = 24, offset = 0): { results: BookCard[]; total: number; ms: number } {
  const t0 = performance.now();
  const fts = ftsQuery(q);
  if (!fts) return { results: [], total: 0, ms: 0 };
  // BM25 with column weights (title 10, authors 6, subjects 1), nudged by real Open Library readership
  // so "dune" returns Herbert's Dune before a study guide with Dune in its subtitle.
  const results = db
    .prepare(
      `SELECT ${CARD_COLS}
       FROM works_fts f JOIN works w ON w.rid = f.rowid
       WHERE works_fts MATCH ?
       ORDER BY bm25(works_fts, 10.0, 6.0, 1.0) - ln(1 + w.ol_readers) * 0.6
       LIMIT ? OFFSET ?`
    )
    .all(fts, limit, offset) as BookCard[];
  const total = db.prepare("SELECT count(*) FROM works_fts WHERE works_fts MATCH ?").pluck().get(fts) as number;
  return { results, total, ms: performance.now() - t0 };
}

export function bookByIsbn(isbn: string): string | null {
  const clean = isbn.replace(/[^0-9X]/gi, "").toUpperCase();
  return (db.prepare("SELECT work_id FROM work_isbns WHERE isbn = ?").pluck().get(clean) as string | undefined) ?? null;
}

export type BrowseFilter = {
  genre?: string;
  mood?: string;
  pace?: string;
  length?: "short" | "medium" | "long";
  sort?: "popular" | "rated" | "new" | "old";
  page?: number;
};

export function browse(f: BrowseFilter, pageSize = 30): { results: BookCard[]; total: number } {
  const where: string[] = [];
  const args: unknown[] = [];
  if (f.genre) {
    where.push("EXISTS (SELECT 1 FROM work_genres g WHERE g.work_id = w.id AND g.genre = ?)");
    args.push(f.genre);
  }
  if (f.mood && (MOODS as readonly string[]).includes(f.mood)) {
    where.push("EXISTS (SELECT 1 FROM tag_votes t JOIN users voter ON voter.id = t.user_id WHERE voter.is_demo = 0 AND t.work_id = w.id AND t.kind = 'mood' AND t.value = ?)");
    args.push(f.mood);
  }
  if (f.pace && (PACES as readonly string[]).includes(f.pace)) {
    where.push("EXISTS (SELECT 1 FROM tag_votes t JOIN users voter ON voter.id = t.user_id WHERE voter.is_demo = 0 AND t.work_id = w.id AND t.kind = 'pace' AND t.value = ?)");
    args.push(f.pace);
  }
  if (f.length === "short") where.push("w.pages < 250");
  if (f.length === "medium") where.push("w.pages BETWEEN 250 AND 450");
  if (f.length === "long") where.push("w.pages > 450");
  const order =
    f.sort === "rated"
      ? "CASE WHEN w.ol_rating_count >= 20 THEN w.ol_rating_avg ELSE 0 END DESC, w.ol_readers DESC"
      : f.sort === "new"
        ? "w.first_year DESC NULLS LAST"
        : f.sort === "old"
          ? "w.first_year ASC NULLS LAST"
          : "w.ol_readers DESC";
  const sqlWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const page = Math.max(1, f.page ?? 1);
  const results = db
    .prepare(`SELECT ${CARD_COLS} FROM works w ${sqlWhere} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(...args, pageSize, (page - 1) * pageSize) as BookCard[];
  const total = db.prepare(`SELECT count(*) FROM works w ${sqlWhere}`).pluck().get(...args) as number;
  return { results, total };
}

export function genreCounts(): Map<string, number> {
  const rows = db.prepare("SELECT genre, count(*) c FROM work_genres GROUP BY genre").all() as { genre: string; c: number }[];
  return new Map(rows.map((r) => [r.genre, r.c]));
}

export function similarBooks(id: string, limit = 12): (BookCard & { score: number })[] {
  return db
    .prepare(
      `SELECT ${CARD_COLS}, s.score FROM similar s JOIN works w ON w.id = s.other_id
       WHERE s.work_id = ? ORDER BY s.score DESC LIMIT ?`
    )
    .all(id, limit) as (BookCard & { score: number })[];
}

export function booksByAuthor(authorId: string, exceptId?: string, limit = 12): BookCard[] {
  return db
    .prepare(
      `SELECT ${CARD_COLS} FROM work_authors wa JOIN works w ON w.id = wa.work_id
       WHERE wa.author_id = ? AND w.id <> ? ORDER BY w.ol_readers DESC LIMIT ?`
    )
    .all(authorId, exceptId ?? "", limit) as BookCard[];
}

export function catalogStats() {
  return db
    .prepare(
      `SELECT (SELECT count(*) FROM works) AS books, (SELECT count(*) FROM authors) AS authors,
              (SELECT count(*) FROM work_isbns) AS isbns, (SELECT count(*) FROM embeddings) AS vectors,
              (SELECT count(*) FROM users WHERE is_demo = 0) AS readers`
    )
    .get() as { books: number; authors: number; isbns: number; vectors: number; readers: number };
}

// ---------- community signals on a book ----------

export function communityRating(workId: string) {
  return db
    .prepare("SELECT avg(rating) AS avg, count(rating) AS count FROM reading r JOIN users u ON u.id = r.user_id WHERE r.work_id = ? AND r.is_private = 0 AND r.rating IS NOT NULL AND u.is_demo = 0")
    .get(workId) as { avg: number | null; count: number };
}

export function tagTally(workId: string, kind: "mood" | "pace" | "spice") {
  return db
    .prepare(
      `SELECT value, count(*) AS votes FROM tag_votes t JOIN users u ON u.id = t.user_id
       WHERE t.work_id = ? AND t.kind = ? AND u.is_demo = 0 GROUP BY value ORDER BY votes DESC`
    )
    .all(workId, kind) as { value: string; votes: number }[];
}

export function myTags(userId: number, workId: string) {
  return db.prepare("SELECT kind, value FROM tag_votes WHERE user_id = ? AND work_id = ?").all(userId, workId) as {
    kind: string;
    value: string;
  }[];
}

export function warningTally(workId: string) {
  // The shown severity is the most common one reported for that warning.
  return db
    .prepare(
      `SELECT warning, count(*) AS reports,
         (SELECT severity FROM content_warnings c2 JOIN users reporter ON reporter.id = c2.user_id WHERE reporter.is_demo = 0 AND c2.work_id = c.work_id AND c2.warning = c.warning
          GROUP BY severity ORDER BY count(*) DESC, CASE severity WHEN 'graphic' THEN 0 WHEN 'moderate' THEN 1 ELSE 2 END LIMIT 1) AS severity
       FROM content_warnings c JOIN users u ON u.id = c.user_id
       WHERE c.work_id = ? AND u.is_demo = 0 GROUP BY warning ORDER BY reports DESC`
    )
    .all(workId) as { warning: string; reports: number; severity: "minor" | "moderate" | "graphic" }[];
}

export function readerCounts(workId: string) {
  return db
    .prepare(
      `SELECT status, count(*) AS n FROM reading r JOIN users u ON u.id = r.user_id
       WHERE r.work_id = ? AND r.is_private = 0 AND u.is_demo = 0 GROUP BY status`
    )
    .all(workId) as { status: Status; n: number }[];
}

export type ReviewRow = {
  username: string;
  display_name: string;
  rating: number | null;
  review: string;
  review_spoiler: number;
  updated_at: number;
  is_demo: number;
};

export function reviewsFor(workId: string, viewerId: number | null, limit = 20): ReviewRow[] {
  // Demo accounts only ever see their own writing, and nobody else sees theirs.
  return db
    .prepare(
      `SELECT u.username, u.display_name, r.rating, r.review, r.review_spoiler, r.updated_at, u.is_demo
       FROM reading r JOIN users u ON u.id = r.user_id
       WHERE r.work_id = ? AND r.review IS NOT NULL AND r.review <> ''
         AND ((u.is_private = 0 AND r.is_private = 0) OR u.id = ?) AND (u.is_demo = 0 OR u.id = ?)
       ORDER BY r.updated_at DESC LIMIT ?`
    )
    .all(workId, viewerId ?? -1, viewerId ?? -1, limit) as ReviewRow[];
}

export type HighlightRow = {
  id: number;
  body: string;
  page: number | null;
  note: string | null;
  username: string;
  saves: number;
  saved_by_me: number;
  mine: number;
};

export function highlightsFor(workId: string, viewerId: number | null, limit = 12): HighlightRow[] {
  return db
    .prepare(
      `SELECT h.id, h.body, h.page, h.note, u.username,
         (SELECT count(*) FROM highlight_saves s JOIN users saver ON saver.id = s.user_id WHERE saver.is_demo = 0 AND s.highlight_id = h.id) AS saves,
         EXISTS (SELECT 1 FROM highlight_saves s WHERE s.highlight_id = h.id AND s.user_id = ?) AS saved_by_me,
         (h.user_id = ?) AS mine
       FROM highlights h JOIN users u ON u.id = h.user_id
       WHERE h.work_id = ? AND ((h.is_public = 1 AND u.is_private = 0 AND u.is_demo = 0) OR h.user_id = ?)
       ORDER BY saves DESC, h.created_at DESC LIMIT ?`
    )
    .all(viewerId ?? -1, viewerId ?? -1, workId, viewerId ?? -1, limit) as HighlightRow[];
}

// ---------- a reader's own data ----------

export function myEntry(userId: number, workId: string): ReadingEntry | null {
  return (db.prepare("SELECT * FROM reading WHERE user_id = ? AND work_id = ?").get(userId, workId) as ReadingEntry) ?? null;
}

export type LibraryRow = BookCard & ReadingEntry;

export function library(userId: number, status?: Status, shelfId?: number, publicOnly = false): LibraryRow[] {
  const args: unknown[] = [userId];
  let extra = publicOnly ? " AND r.is_private = 0" : "";
  if (status) {
    extra += " AND r.status = ?";
    args.push(status);
  }
  if (shelfId) {
    extra += " AND EXISTS (SELECT 1 FROM shelf_items si WHERE si.shelf_id = ? AND si.work_id = r.work_id)";
    args.push(shelfId);
  }
  return db
    .prepare(
      `SELECT ${CARD_COLS}, r.* FROM reading r JOIN works w ON w.id = r.work_id
       WHERE r.user_id = ? ${extra}
       ORDER BY CASE r.status WHEN 'reading' THEN 0 WHEN 'want' THEN 1 ELSE 2 END, coalesce(r.finished_at, r.updated_at) DESC`
    )
    .all(...args) as LibraryRow[];
}

export function statusCounts(userId: number, publicOnly = false) {
  const rows = db.prepare("SELECT status, count(*) n FROM reading WHERE user_id = ? AND (? = 0 OR is_private = 0) GROUP BY status").all(userId, Number(publicOnly)) as {
    status: Status;
    n: number;
  }[];
  const out: Record<Status, number> = { want: 0, reading: 0, read: 0, dnf: 0 };
  for (const r of rows) out[r.status] = r.n;
  return out;
}

export function shelvesOf(userId: number) {
  return db
    .prepare(
      `SELECT s.id, s.name, s.slug, (SELECT count(*) FROM shelf_items i WHERE i.shelf_id = s.id) AS n
       FROM shelves s WHERE s.user_id = ? ORDER BY s.name`
    )
    .all(userId) as { id: number; name: string; slug: string; n: number }[];
}

export function shelvesWithBook(userId: number, workId: string): number[] {
  return db
    .prepare("SELECT s.id FROM shelves s JOIN shelf_items i ON i.shelf_id = s.id WHERE s.user_id = ? AND i.work_id = ?")
    .pluck()
    .all(userId, workId) as number[];
}

export function goalFor(userId: number, year: number, publicOnly = false) {
  const goal = db.prepare("SELECT kind, target FROM goals WHERE user_id = ? AND year = ?").get(userId, year) as
    | { kind: "books" | "pages"; target: number }
    | undefined;
  const start = Date.UTC(year, 0, 1) / 1000;
  const end = Date.UTC(year + 1, 0, 1) / 1000;
  const done = db
    .prepare(
      `SELECT count(*) AS books, coalesce(sum(w.pages), 0) AS pages FROM reading r JOIN works w ON w.id = r.work_id
       WHERE r.user_id = ? AND (? = 0 OR r.is_private = 0) AND r.status = 'read' AND r.finished_at >= ? AND r.finished_at < ?`
    )
    .get(userId, Number(publicOnly), start, end) as { books: number; pages: number };
  return { goal: goal ?? null, done };
}

export function userByName(username: string) {
  return db
    .prepare("SELECT id, username, display_name, bio, is_private, is_demo, created_at FROM users WHERE username = ?")
    .get(username) as
    | { id: number; username: string; display_name: string; bio: string; is_private: number; is_demo: number; created_at: number }
    | undefined;
}
