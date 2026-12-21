// Embeds every book that has no vector yet, then rebuilds the "similar books" table.
// Usage: LIBREX_ALLOW_MODEL_DOWNLOAD=1 npm run seed:embed
import { openDb } from "../lib/server/open-db";
import { embed } from "../lib/server/embedder";
import { bookText, toBlob, loadMatrix, topK, EMBED_MODEL } from "../lib/server/vectors";
import { GENRE_BY_SLUG } from "../lib/genres";
import { hybridScore, jaccard } from "../lib/similar";

type Row = { id: string; title: string; subtitle: string | null; description: string | null; authors: string | null; genres: string | null; subjects: string | null };
const db = openDb();
// --all re-embeds every book, e.g. after genre rules change (genres are part of the embedded text).
if (process.argv.includes("--all")) db.exec("DELETE FROM embeddings");
const rows = db.prepare(`
  SELECT w.id, w.title, w.subtitle, w.description,
    (SELECT group_concat(a.name, ', ') FROM work_authors wa JOIN authors a ON a.id = wa.author_id WHERE wa.work_id = w.id) AS authors,
    (SELECT group_concat(genre, ',') FROM work_genres WHERE work_id = w.id) AS genres,
    (SELECT group_concat(subject, ', ') FROM (SELECT subject FROM work_subjects WHERE work_id = w.id LIMIT 8)) AS subjects
  FROM works w LEFT JOIN embeddings e ON e.work_id = w.id
  WHERE e.work_id IS NULL`).all() as Row[];

const insert = db.prepare("INSERT OR REPLACE INTO embeddings (work_id, model, vec) VALUES (?, ?, ?)");
const t0 = Date.now();
for (let i = 0; i < rows.length; i += 32) {
  const batch = rows.slice(i, i + 32);
  const vecs = await embed(
    batch.map((r) =>
      bookText({
        ...r,
        authors: r.authors ?? "",
        genres: (r.genres ?? "").split(",").filter(Boolean).map((g: string) => GENRE_BY_SLUG.get(g)?.name ?? g).join(", "),
        subjects: r.subjects ?? "",
      })
    )
  );
  db.transaction(() => batch.forEach((r, j) => insert.run(r.id, EMBED_MODEL, toBlob(vecs[j]))))();
  process.stdout.write(`\rembedded ${Math.min(i + 32, rows.length)}/${rows.length}`);
}
console.log(`\nembedding took ${((Date.now() - t0) / 1000).toFixed(1)} s`);

// Similar books: top 13 neighbours per book, brute force.
const m = loadMatrix(db);
const t1 = Date.now();
db.transaction(() => {
  db.exec("DELETE FROM similar");
  const ins = db.prepare("INSERT INTO similar (work_id, other_id, score) VALUES (?, ?, ?)");
  const genres = new Map<string, string[]>();
  for (const r of db.prepare("SELECT work_id, genre FROM work_genres").all() as { work_id: string; genre: string }[]) {
    genres.set(r.work_id, [...(genres.get(r.work_id) ?? []), r.genre]);
  }
  const readers = new Map((db.prepare("SELECT id, ol_readers FROM works").all() as { id: string; ol_readers: number | null }[]).map((r) => [r.id, Math.log1p(r.ol_readers ?? 0)]));
  const maxPop = Math.max(1, ...readers.values());
  for (let i = 0; i < m.ids.length; i++) {
    const id = m.ids[i];
    const q = m.data.subarray(i * 384, (i + 1) * 384);
    const mine = genres.get(id) ?? [];
    const ranked = topK(m, q, 60, new Set([id]))
      .map((n) => ({ id: n.id, score: hybridScore(n.score, jaccard(mine, genres.get(n.id) ?? []), (readers.get(n.id) ?? 0) / maxPop) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 13);
    for (const n of ranked) ins.run(id, n.id, Math.round(n.score * 1000) / 1000);
  }
})();
console.log(`similar table for ${m.ids.length} books in ${Date.now() - t1} ms`);
