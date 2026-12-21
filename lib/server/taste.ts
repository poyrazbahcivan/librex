import "server-only";
import { db } from "./db";
import { centroid } from "./vectors";
import { vectorOf } from "./recommend";
import { adjustedCosine, tasteMatch, vectorSimilarity } from "@/lib/taste";

function ratings(userId: number) {
  const rows = db.prepare("SELECT work_id, rating FROM public_reading WHERE user_id = ? AND rating IS NOT NULL").all(userId) as { work_id: string; rating: number }[];
  return new Map(rows.map((r) => [r.work_id, r.rating]));
}

function libraryVector(userId: number) {
  const ids = db.prepare("SELECT work_id FROM public_reading WHERE user_id = ? AND status IN ('read','reading')").pluck().all(userId) as string[];
  const vs = ids.map((id) => vectorOf(id)).filter(Boolean) as Float32Array[];
  return vs.length ? centroid(vs.map((v) => ({ v, w: 1 }))) : null;
}

export function matchBetween(a: number, b: number) {
  const r = adjustedCosine(ratings(a), ratings(b));
  const va = libraryVector(a), vb = libraryVector(b);
  const m = tasteMatch(r, va && vb ? vectorSimilarity(va, vb) : null);
  return { ...m, shared: r.shared };
}
