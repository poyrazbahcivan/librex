import "server-only";
import { db } from "./db";
import { GENRE_BY_SLUG } from "@/lib/genres";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Everything the stats and year pages show, computed from the reader's own log. */
export function readingStats(userId: number, year: number | null, publicOnly = false) {
  const range = year ? [Date.UTC(year, 0, 1) / 1000, Date.UTC(year + 1, 0, 1) / 1000] : [0, 2 ** 40];
  const finished = db
    .prepare(
      `SELECT r.work_id, r.rating, r.finished_at, r.started_at, w.pages, w.title, w.first_year
       FROM reading r JOIN works w ON w.id = r.work_id
       WHERE r.user_id = ? AND (? = 0 OR r.is_private = 0) AND r.status = 'read' AND r.finished_at >= ? AND r.finished_at < ?
       ORDER BY r.finished_at`
    )
    .all(userId, Number(publicOnly), ...range) as { work_id: string; rating: number | null; finished_at: number; started_at: number | null; pages: number | null; title: string; first_year: number | null }[];

  const books = finished.length;
  const pages = finished.reduce((s, b) => s + (b.pages ?? 0), 0);
  const rated = finished.filter((b) => b.rating !== null);
  const avgRating = rated.length ? rated.reduce((s, b) => s + b.rating!, 0) / rated.length : null;
  const durations = finished.filter((b) => b.started_at && b.finished_at > b.started_at).map((b) => (b.finished_at - b.started_at!) / 86400);
  const avgDays = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null;

  const perMonth = MONTHS.map((label) => ({ label, value: 0, pages: 0 }));
  if (year) for (const b of finished) {
    const m = new Date(b.finished_at * 1000).getUTCMonth();
    perMonth[m].value++;
    perMonth[m].pages += b.pages ?? 0;
  }

  const ids = finished.map((b) => b.work_id);
  const inList = ids.length ? ids.map(() => "?").join(",") : "''";
  const genres = (db
    .prepare(`SELECT genre, count(*) AS n FROM work_genres WHERE work_id IN (${inList}) GROUP BY genre ORDER BY n DESC LIMIT 8`)
    .all(...ids) as { genre: string; n: number }[]).map((g) => ({ label: GENRE_BY_SLUG.get(g.genre)?.name ?? g.genre, value: g.n }));
  const authors = (db
    .prepare(
      `SELECT a.name, count(*) AS n FROM work_authors wa JOIN authors a ON a.id = wa.author_id
       WHERE wa.work_id IN (${inList}) GROUP BY a.id ORDER BY n DESC, a.name LIMIT 5`
    )
    .all(...ids) as { name: string; n: number }[]).filter((a) => a.n > 1);
  const moods = (db
    .prepare(`SELECT value, count(*) AS n FROM tag_votes WHERE user_id = ? AND kind = 'mood' AND work_id IN (${inList}) GROUP BY value ORDER BY n DESC LIMIT 6`)
    .all(userId, ...ids) as { value: string; n: number }[]).map((m) => ({ label: m.value, value: m.n }));
  const paces = (db.prepare(`SELECT value AS label, count(*) AS n FROM tag_votes WHERE user_id = ? AND kind = 'pace' AND work_id IN (${inList}) GROUP BY value ORDER BY n DESC`)
    .all(userId, ...ids) as { label: string; n: number }[]).map(({ label, n }) => ({ label, value: n }));
  const ratingDist = [1, 2, 3, 4, 5].map((s) => ({ label: `${s} star${s > 1 ? "s" : ""}`, value: rated.filter((b) => Math.ceil(b.rating! - 0.001) === s).length }));
  const longest = [...finished].filter((b) => b.pages).sort((a, b) => b.pages! - a.pages!)[0] ?? null;
  const shortest = [...finished].filter((b) => b.pages).sort((a, b) => a.pages! - b.pages!)[0] ?? null;
  const oldest = [...finished].filter((b) => b.first_year).sort((a, b) => a.first_year! - b.first_year!)[0] ?? null;
  const topRated = rated.length ? [...rated].sort((a, b) => b.rating! - a.rating! || b.finished_at - a.finished_at)[0] : null;
  const dnf = db.prepare("SELECT count(*) FROM reading WHERE user_id = ? AND (? = 0 OR is_private = 0) AND status = 'dnf' AND updated_at >= ? AND updated_at < ?").pluck().get(userId, Number(publicOnly), ...range) as number;

  return { books, pages, avgRating, avgDays, perMonth, genres, authors, moods, paces, ratingDist, longest, shortest, oldest, topRated, dnf, finished };
}

export function activeYears(userId: number): number[] {
  return db
    .prepare("SELECT DISTINCT CAST(strftime('%Y', finished_at, 'unixepoch') AS INTEGER) FROM reading WHERE user_id = ? AND status = 'read' AND finished_at IS NOT NULL ORDER BY 1 DESC")
    .pluck()
    .all(userId) as number[];
}
