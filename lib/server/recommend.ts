import "server-only";
import { db } from "./db";
import { centroid, DIM, loadMatrix, topK, type Matrix } from "./vectors";
import { CARD_COLS, getCards } from "./queries";
import type { BookCard } from "@/lib/types";

// The vector matrix is loaded once and reloaded only when the catalog's embedding count changes.
let cache: { count: number; m: Matrix } | null = null;
export function matrix(): Matrix {
  const count = db.prepare("SELECT count(*) FROM embeddings").pluck().get() as number;
  if (!cache || cache.count !== count) cache = { count, m: loadMatrix(db) };
  return cache.m;
}

export function vectorOf(id: string): Float32Array | null {
  const m = matrix();
  const i = m.index.get(id);
  return i === undefined ? null : m.data.subarray(i * DIM, (i + 1) * DIM);
}

/**
 * Personal picks: a taste vector from the reader's books (weighted by rating, finished books count
 * more than wishlist), then the nearest unread books. Explains each pick with the closest book read.
 */
export function picksFor(userId: number, k = 12): { book: BookCard; because: string | null }[] {
  const rows = db.prepare("SELECT work_id, status, rating FROM reading WHERE user_id = ?").all(userId) as {
    work_id: string;
    status: string;
    rating: number | null;
  }[];
  const seeds: { id: string; v: Float32Array; w: number }[] = [];
  for (const r of rows) {
    const v = vectorOf(r.work_id);
    if (!v) continue;
    let w = r.status === "read" ? 1 : r.status === "reading" ? 0.8 : r.status === "want" ? 0.4 : -0.3;
    if (r.rating !== null) w = (r.rating - 2.75) / 1.25; // 5 stars => +1.8, 1 star => -1.4
    seeds.push({ id: r.work_id, v, w });
  }
  const positive = seeds.filter((s) => s.w > 0);
  if (!positive.length) return [];
  const q = centroid(seeds.map((s) => ({ v: s.v, w: s.w })));
  const exclude = new Set(rows.map((r) => r.work_id));
  const hits = topK(matrix(), q, k, exclude);
  const cards = getCards(hits.map((h) => h.id));
  return cards.map((book) => {
    const bv = vectorOf(book.id)!;
    let best: { id: string; s: number } | null = null;
    for (const s of positive) {
      let d = 0;
      for (let i = 0; i < DIM; i++) d += bv[i] * s.v[i];
      if (!best || d > best.s) best = { id: s.id, s: d };
    }
    const title = best ? (db.prepare("SELECT title FROM works WHERE id = ?").pluck().get(best.id) as string) : null;
    return { book, because: title };
  });
}

/** Free-text "vibe" search: embed the query with the local model, return nearest books. */
export async function vibeSearch(q: string, k = 24): Promise<{ results: (BookCard & { score: number })[]; ms: number }> {
  const t0 = performance.now();
  const { embed } = await import("./embedder");
  const [v] = await embed([q.slice(0, 300)]);
  const hits = topK(matrix(), v, k);
  const cards = new Map(getCards(hits.map((h) => h.id)).map((c) => [c.id, c]));
  return {
    results: hits.map((h) => ({ ...(cards.get(h.id) as BookCard), score: h.score })).filter((r) => r.id),
    ms: performance.now() - t0,
  };
}

export { CARD_COLS };
