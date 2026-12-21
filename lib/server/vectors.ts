import type Database from "better-sqlite3";

export const EMBED_MODEL = "Xenova/all-MiniLM-L6-v2";
export const DIM = 384;

// Text that represents a book for the embedding model. Kept short: MiniLM truncates at 256 tokens.
export function bookText(w: { title: string; subtitle?: string | null; authors: string; genres: string; subjects: string; description?: string | null }) {
  return [
    w.title + (w.subtitle ? `: ${w.subtitle}` : ""),
    `by ${w.authors}`,
    w.genres && `Genres: ${w.genres}`,
    w.subjects && `Themes: ${w.subjects}`,
    w.description?.slice(0, 700),
  ]
    .filter(Boolean)
    .join(". ");
}

export const toBlob = (v: Float32Array) => Buffer.from(v.buffer, v.byteOffset, v.byteLength);
export const fromBlob = (b: Buffer) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));

export function dot(a: Float32Array, b: Float32Array, bOffset = 0) {
  let s = 0;
  for (let i = 0; i < DIM; i++) s += a[i] * b[bOffset + i];
  return s;
}

// All vectors packed into one matrix for a cache-friendly brute-force scan.
// 3,000 books x 384 dims is 4.6 MB and a full scan takes about 1 ms, so an ANN index is not worth its complexity.
export type Matrix = { ids: string[]; index: Map<string, number>; data: Float32Array };

export function loadMatrix(db: Database.Database): Matrix {
  const rows = db.prepare("SELECT work_id, vec FROM embeddings ORDER BY work_id").all() as { work_id: string; vec: Buffer }[];
  const data = new Float32Array(rows.length * DIM);
  const ids: string[] = [];
  const index = new Map<string, number>();
  rows.forEach((r, i) => {
    data.set(fromBlob(r.vec), i * DIM);
    ids.push(r.work_id);
    index.set(r.work_id, i);
  });
  return { ids, index, data };
}

// Top-k by cosine similarity (vectors are normalised, so dot product = cosine).
export function topK(m: Matrix, q: Float32Array, k: number, exclude?: Set<string>) {
  const best: { id: string; score: number }[] = [];
  for (let i = 0; i < m.ids.length; i++) {
    const id = m.ids[i];
    if (exclude?.has(id)) continue;
    const score = dot(q, m.data, i * DIM);
    if (best.length < k) {
      best.push({ id, score });
      best.sort((a, b) => b.score - a.score);
    } else if (score > best[k - 1].score) {
      best[k - 1] = { id, score };
      best.sort((a, b) => b.score - a.score);
    }
  }
  return best;
}

export function centroid(vectors: { v: Float32Array; w: number }[]) {
  const c = new Float32Array(DIM);
  for (const { v, w } of vectors) for (let i = 0; i < DIM; i++) c[i] += v[i] * w;
  let n = 0;
  for (let i = 0; i < DIM; i++) n += c[i] * c[i];
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < DIM; i++) c[i] /= n;
  return c;
}
