import { describe, expect, it } from "vitest";
import { adjustedCosine, tasteMatch } from "@/lib/taste";
import { hybridScore, jaccard } from "@/lib/similar";

const m = (o: Record<string, number>) => new Map(Object.entries(o));

describe("adjustedCosine", () => {
  it("matches a harsh and a generous rater who rank books the same way", () => {
    const harsh = m({ a: 1, b: 2, c: 3 });
    const generous = m({ a: 3, b: 4, c: 5 });
    expect(adjustedCosine(harsh, generous).score).toBeCloseTo(1);
  });
  it("is -1 for opposite rankings", () => {
    expect(adjustedCosine(m({ a: 1, b: 3, c: 5 }), m({ a: 5, b: 3, c: 1 })).score).toBeCloseTo(-1);
  });
  it("reports no overlap", () => {
    expect(adjustedCosine(m({ a: 4 }), m({ b: 4 }))).toEqual({ score: 0, shared: 0 });
  });
  it("handles flat raters without dividing by zero", () => {
    const r = adjustedCosine(m({ a: 4, b: 4, c: 4 }), m({ a: 3, b: 3, c: 3 }));
    expect(Number.isFinite(r.score)).toBe(true);
  });
});

describe("tasteMatch", () => {
  it("uses ratings once three books overlap", () => {
    expect(tasteMatch({ score: 1, shared: 3 }, null)).toEqual({ percent: 100, basis: "ratings" });
  });
  it("falls back to library similarity, stretched to 0..100", () => {
    expect(tasteMatch({ score: 0, shared: 1 }, 0.95).percent).toBe(100);
    expect(tasteMatch({ score: 0, shared: 1 }, 0.3).percent).toBe(0);
    expect(tasteMatch({ score: 0, shared: 0 }, 0.625)).toEqual({ percent: 50, basis: "libraries" });
  });
  it("says so when there is nothing to compare", () => {
    expect(tasteMatch({ score: 0, shared: 0 }, null).basis).toBe("none");
  });
});

describe("similar-books ranking", () => {
  it("jaccard", () => {
    expect(jaccard(["a", "b"], ["b", "c"])).toBeCloseTo(1 / 3);
    expect(jaccard([], ["a"])).toBe(0);
  });
  it("genre overlap can lift a slightly less similar book above an off-genre one", () => {
    const sameGenre = hybridScore(0.43, 1, 0.5);
    const offGenre = hybridScore(0.46, 0, 0.5);
    expect(sameGenre).toBeGreaterThan(offGenre);
  });
});
