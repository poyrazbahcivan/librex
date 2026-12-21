// Taste match between two readers. Pure functions so they are unit-tested (tests/unit/taste.test.ts).

/** Adjusted cosine over books both readers rated: each rating is centred on that reader's own mean,
 *  so a harsh rater and a generous rater who rank books the same way still match. Returns -1..1. */
export function adjustedCosine(a: Map<string, number>, b: Map<string, number>): { score: number; shared: number } {
  const shared = [...a.keys()].filter((k) => b.has(k));
  if (shared.length === 0) return { score: 0, shared: 0 };
  const mean = (m: Map<string, number>) => [...m.values()].reduce((s, v) => s + v, 0) / m.size;
  const ma = mean(a), mb = mean(b);
  let dot = 0, na = 0, nb = 0;
  for (const k of shared) {
    const x = a.get(k)! - ma, y = b.get(k)! - mb;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) {
    // Both rated everything at their own mean: agreement is all we can say.
    return { score: na === nb ? 1 : 0, shared: shared.length };
  }
  return { score: dot / Math.sqrt(na * nb), shared: shared.length };
}

/** Cosine between two library taste vectors (already L2-normalised). */
export function vectorSimilarity(a: Float32Array, b: Float32Array) {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += a[i] * b[i];
  return d;
}

/**
 * Final match percentage. With 3+ shared ratings the rating agreement leads; the library vectors
 * (what kinds of books each reader keeps) fill in, and carry the score alone when there is no overlap.
 * MiniLM library centroids sit between about 0.3 (unrelated) and 0.95 (same shelf), so that range is
 * stretched to 0..1 before mixing.
 */
export function tasteMatch(ratings: { score: number; shared: number }, libraryCos: number | null): { percent: number; basis: "ratings" | "libraries" | "none" } {
  const lib = libraryCos === null ? null : Math.min(1, Math.max(0, (libraryCos - 0.3) / 0.65));
  if (ratings.shared >= 3) {
    const r = (ratings.score + 1) / 2;
    const mixed = lib === null ? r : 0.65 * r + 0.35 * lib;
    return { percent: Math.round(mixed * 100), basis: "ratings" };
  }
  if (lib !== null) return { percent: Math.round(lib * 100), basis: "libraries" };
  return { percent: 0, basis: "none" };
}
