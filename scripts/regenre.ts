// Recomputes work_genres from stored subjects after a change to lib/genres.ts. Idempotent.
import { openDb } from "../lib/server/open-db";
import { genresFor } from "../lib/genres";

const db = openDb();
const works = db.prepare("SELECT id, (SELECT group_concat(subject, char(31)) FROM work_subjects s WHERE s.work_id = w.id) AS subjects FROM works w").all() as { id: string; subjects: string | null }[];
const before = new Map((db.prepare("SELECT work_id, group_concat(genre) AS g FROM work_genres GROUP BY work_id").all() as { work_id: string; g: string }[]).map((r) => [r.work_id, r.g.split(",")]));
let changed = 0;
db.transaction(() => {
  const del = db.prepare("DELETE FROM work_genres WHERE work_id = ?");
  const ins = db.prepare("INSERT OR IGNORE INTO work_genres (work_id, genre) VALUES (?, ?)");
  for (const w of works) {
    const prev = before.get(w.id) ?? [];
    let next = genresFor(w.subjects ? w.subjects.split("\x1f") : []);
    // Nothing matches now: keep what it had (it came from the genre search that found it), minus the old loose classics rule.
    if (next.length === 0) next = prev.length > 1 ? prev.filter((g) => g !== "classics") : prev;
    if (next.join() !== prev.join()) changed++;
    del.run(w.id);
    for (const g of next) ins.run(w.id, g);
  }
})();
const counts = db.prepare("SELECT genre, count(*) AS n FROM work_genres GROUP BY genre ORDER BY n DESC").all() as { genre: string; n: number }[];
console.log(`${changed} of ${works.length} books changed`);
console.log(counts.map((c) => `${c.genre}:${c.n}`).join("  "));
