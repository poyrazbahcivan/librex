import "server-only";
import { csvCell } from "@/lib/csv";
import { db } from "./db";

type LibRow = { id: string; title: string; authors: string | null; status: string; rating: number | null; page: number; pages: number | null; started_at: number | null; finished_at: number | null; review: string | null; review_spoiler: number; reflection: string | null; isbn: string | null };
const iso = (t: number | null) => (t ? new Date(t * 1000).toISOString() : null);

/** Everything a reader has put into Librex, in one JSON document. */
export function exportUser(userId: number) {
  const user = db.prepare("SELECT username, display_name, email, bio, is_private, created_at FROM users WHERE id = ?").get(userId) as Record<string, unknown> & { created_at: number };
  const rows = <T,>(sql: string) => db.prepare(sql).all(userId) as T[];
  return {
    format: "librex-export",
    version: 1,
    exported_at: new Date().toISOString(),
    user: { ...user, created_at: iso(user.created_at) },
    library: rows<LibRow>(
      `SELECT r.work_id AS id, w.title, (SELECT group_concat(a.name, ', ') FROM work_authors wa JOIN authors a ON a.id = wa.author_id WHERE wa.work_id = w.id) AS authors,
              r.is_private, r.status, r.rating, r.progress AS page, w.pages, r.started_at, r.finished_at, r.review, r.review_spoiler, r.reflection,
              (SELECT group_concat(isbn) FROM (SELECT isbn FROM work_isbns WHERE work_id = w.id LIMIT 1)) AS isbn
       FROM reading r JOIN works w ON w.id = r.work_id WHERE r.user_id = ? ORDER BY r.updated_at DESC`
    ).map((r) => ({ ...r, started_at: iso(r.started_at), finished_at: iso(r.finished_at), review_spoiler: !!r.review_spoiler })),
    shelves: (rows<{ id: number; name: string }>("SELECT id, name FROM shelves WHERE user_id = ?")).map((s) => ({
      name: s.name,
      books: db.prepare("SELECT work_id FROM shelf_items WHERE shelf_id = ?").pluck().all(s.id),
    })),
    goals: rows("SELECT year, kind, target FROM goals WHERE user_id = ? ORDER BY year"),
    journal: rows<{ created_at: number }>("SELECT work_id, page, note, created_at FROM progress_log WHERE user_id = ? ORDER BY created_at").map((r) => ({ ...r, created_at: iso(r.created_at) })),
    highlights: rows<{ created_at: number }>("SELECT work_id, page, body, note, is_public, created_at FROM highlights WHERE user_id = ?").map((r) => ({ ...r, created_at: iso(r.created_at) })),
    tags: rows("SELECT work_id, kind, value FROM tag_votes WHERE user_id = ?"),
    content_warnings: rows("SELECT work_id, warning, severity FROM content_warnings WHERE user_id = ?"),
    posts: rows<{ created_at: number }>("SELECT work_id, club_id, page, body, is_spoiler, created_at FROM posts WHERE user_id = ?").map((r) => ({ ...r, created_at: iso(r.created_at) })),
    lists: rows("SELECT l.kind, l.title, l.slug, l.description FROM lists l WHERE l.user_id = ?"),
    following: db.prepare("SELECT u.username FROM follows f JOIN users u ON u.id = f.followee_id WHERE f.follower_id = ?").pluck().all(userId),
    saved_passages: rows("SELECT highlight_id FROM highlight_saves WHERE user_id = ?"),
    list_entries: rows("SELECT list_id, work_id, note FROM list_entries WHERE added_by = ?"),
    votes: rows("SELECT list_id, work_id FROM list_votes WHERE user_id = ?"),
    clubs: rows("SELECT slug, name, description, work_id, is_private FROM clubs WHERE owner_id = ?"),
    memberships: rows("SELECT club_id, joined_at FROM club_members WHERE user_id = ?"),
    schedules: rows("SELECT s.* FROM club_schedule s JOIN clubs c ON c.id = s.club_id WHERE c.owner_id = ?"),
    swap_requests: rows("SELECT id, offer_id, state, created_at FROM swap_requests WHERE requester_id = ?"),
    swap_messages: rows("SELECT request_id, body, created_at FROM swap_messages WHERE user_id = ?"),
    import_reports: rows("SELECT source, report, created_at FROM imports WHERE user_id = ?"),
    swap_offers: rows("SELECT work_id, condition, format, region, note, state FROM swap_offers WHERE user_id = ?"),
  };
}

/** Library as CSV, with Goodreads-compatible column names so it imports back into other trackers. */
export function exportCsv(userId: number) {
  const lib = exportUser(userId).library;
  const shelf = { want: "to-read", reading: "currently-reading", read: "read", dnf: "did-not-finish" } as Record<string, string>;
  const head = ["Title", "Author", "ISBN13", "My Rating", "Number of Pages", "Date Read", "Date Added", "Exclusive Shelf", "My Review", "Librex ID"];
  const lines = lib.map((r) =>
    [r.title, r.authors, r.isbn, r.rating ?? "", r.pages ?? "", r.finished_at?.slice(0, 10) ?? "", r.started_at?.slice(0, 10) ?? "", shelf[r.status], r.review ?? "", r.id].map(csvCell).join(",")
  );
  return [head.join(","), ...lines].join("\r\n") + "\r\n";
}
