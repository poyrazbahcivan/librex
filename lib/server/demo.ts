import type Database from "better-sqlite3";
import { token } from "./crypto";

const DEMO_HOURS = 24;

// A sample library built from real catalog books. Ratings, dates and progress are the visitor's
// own sample data: demo accounts never appear in public counts, reviews or votes.
export function createDemoUser(db: Database.Database, now = Date.now()) {
  const pick = (genre: string, n: number, skip: Set<string>) =>
    (db
      .prepare(
        `SELECT w.id, w.pages FROM works w JOIN work_genres g ON g.work_id = w.id
         WHERE g.genre = ? AND w.pages BETWEEN 120 AND 900 ORDER BY w.ol_readers DESC LIMIT 40`
      )
      .all(genre) as { id: string; pages: number }[])
      .filter((b) => !skip.has(b.id))
      .slice(0, n);

  const used = new Set<string>();
  const take = (genre: string, n: number) => {
    const out = pick(genre, n, used);
    out.forEach((b) => used.add(b.id));
    return out;
  };
  const read = [
    ...take("science-fiction", 3), ...take("fantasy", 3), ...take("mystery", 2), ...take("classics", 2),
    ...take("science", 2), ...take("history", 1), ...take("programming", 1), ...take("biography", 1),
    ...take("thriller", 1), ...take("philosophy", 1),
  ];
  const reading = [...take("fantasy", 1), ...take("engineering", 1), ...take("literary-fiction", 1)];
  const want = [...take("science-fiction", 2), ...take("horror", 1), ...take("physics", 1), ...take("memoir", 1), ...take("mathematics", 1), ...take("dystopian", 1)];
  const dnf = take("self-help", 1);

  const suffix = token(4).replace(/[^a-z0-9]/gi, "").slice(0, 6).toLowerCase() || "reader";
  const nowS = Math.floor(now / 1000);
  const tx = db.transaction(() => {
    const id = Number(
      db.prepare("INSERT INTO users (username, display_name, bio, is_demo, expires_at, is_private) VALUES (?, ?, ?, 1, ?, 1)").run(
        `demo_${suffix}`, "Demo reader", "A sample library for trying Librex.", nowS + DEMO_HOURS * 3600
      ).lastInsertRowid
    );
    const ins = db.prepare(
      "INSERT INTO reading (user_id, work_id, status, rating, progress, started_at, finished_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const ratings = [4.5, 4, 5, 3.75, 4.25, 3.5, 4, 5, 3, 4.5, 4, 3.25, 4.75, 4, 3.5, 4.25, 4];
    const year = new Date(now).getUTCFullYear();
    const dayOfYear = Math.floor((now - Date.UTC(year, 0, 1)) / 86400000);
    read.forEach((b, i) => {
      // Spread finishes across this year and the end of last year, oldest first.
      const daysAgo = Math.round(((i + 0.5) / read.length) * (dayOfYear + 70));
      const finished = nowS - daysAgo * 86400;
      ins.run(id, b.id, "read", ratings[i % ratings.length], b.pages, finished - (8 + (i % 9) * 3) * 86400, finished, finished);
    });
    reading.forEach((b, i) => ins.run(id, b.id, "reading", null, Math.round(b.pages * [0.62, 0.28, 0.45][i]), nowS - (6 + i * 5) * 86400, null, nowS - i * 3600));
    want.forEach((b, i) => ins.run(id, b.id, "want", null, 0, null, null, nowS - (i + 1) * 86400));
    dnf.forEach((b) => ins.run(id, b.id, "dnf", 2, Math.round(b.pages * 0.3), nowS - 50 * 86400, null, nowS - 40 * 86400));
    // A few journal entries so the progress history is not empty.
    const log = db.prepare("INSERT INTO progress_log (user_id, work_id, page, created_at) VALUES (?, ?, ?, ?)");
    reading.forEach((b, i) => {
      const target = Math.round(b.pages * [0.62, 0.28, 0.45][i]);
      for (let k = 1; k <= 4; k++) log.run(id, b.id, Math.round((target * k) / 4), nowS - (5 - k) * 86400 - i * 3600);
    });
    const shelf = Number(db.prepare("INSERT INTO shelves (user_id, name, slug) VALUES (?, 'Favorites', 'favorites')").run(id).lastInsertRowid);
    read.filter((_, i) => ratings[i % ratings.length] >= 4.5).forEach((b) => db.prepare("INSERT INTO shelf_items (shelf_id, work_id) VALUES (?, ?)").run(shelf, b.id));
    db.prepare("INSERT INTO goals (user_id, year, kind, target) VALUES (?, ?, 'books', 24)").run(id, year);
    return id;
  });
  return tx();
}

export function purgeExpiredDemos(db: Database.Database) {
  return db.prepare("DELETE FROM users WHERE is_demo = 1 AND expires_at < unixepoch()").run().changes;
}
