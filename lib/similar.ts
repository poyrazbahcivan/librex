// Hybrid "similar books" ranking. Pure: unit-tested.
// Embedding cosine alone over-weights writing style and blurb wording (Dune -> a YA soccer novel), so the
// top candidates by meaning are re-ranked with genre overlap and a light popularity prior.

export function jaccard(a: readonly string[], b: readonly string[]): number {
  if (!a.length || !b.length) return 0;
  const A = new Set(a);
  let inter = 0;
  for (const x of new Set(b)) if (A.has(x)) inter++;
  return inter / (A.size + new Set(b).size - inter);
}

export const SIMILAR_WEIGHTS = { cosine: 0.72, genre: 0.24, popularity: 0.04 };

/** popularity is ln(1 + readers) normalised to 0..1 across the catalog. */
export function hybridScore(cosine: number, genreOverlap: number, popularity: number, w = SIMILAR_WEIGHTS): number {
  return w.cosine * cosine + w.genre * genreOverlap + w.popularity * popularity;
}
