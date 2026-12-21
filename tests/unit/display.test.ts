import { describe, expect, it } from "vitest";
import { asciiFold, displayPayload, expectedByToday } from "@/lib/display";

describe("asciiFold", () => {
  it("folds accents, smart quotes and dashes to ASCII", () => {
    expect(asciiFold("Les Misérables")).toBe("Les Miserables");
    expect(asciiFold("Dirk Gently\u2019s \u201cHolistic\u201d Agency \u2014 1")).toBe(`Dirk Gently's "Holistic" Agency - 1`);
  });
  it("drops characters a bitmap font cannot draw and truncates with dots", () => {
    expect(asciiFold("三体 The Three-Body Problem")).toBe("The Three-Body Problem");
    expect(asciiFold("a".repeat(80), 10)).toBe("aaaaaaa...");
  });
});

describe("expectedByToday", () => {
  it("is zero on New Year and half the target at mid-year", () => {
    expect(expectedByToday(24, new Date(Date.UTC(2026, 0, 1)))).toBe(0);
    expect(expectedByToday(24, new Date(Date.UTC(2026, 6, 2, 12)))).toBeCloseTo(12, 0);
  });
});

describe("displayPayload", () => {
  const now = new Date(Date.UTC(2026, 6, 2, 12));
  it("keeps at most three books, first author only, and never a zero page count", () => {
    const books = Array.from({ length: 5 }, (_, i) => ({ title: `Book ${i}`, authors: "A, B", progress: 10, pages: i === 0 ? null : 300 }));
    const p = displayPayload("Démo", books, null, { books: 0, pages: 0 }, now);
    expect(p.reading).toHaveLength(3);
    expect(p.reading[0]).toEqual({ title: "Book 0", author: "A", page: 10, pages: 10 });
    expect(p.name).toBe("Demo");
    expect(p.goal).toBeNull();
  });
  it("reports goal progress in the goal's own unit", () => {
    const p = displayPayload("x", [], { kind: "pages", target: 10000 }, { books: 3, pages: 4200 }, now);
    expect(p.goal).toMatchObject({ kind: "pages", target: 10000, done: 4200 });
    expect(JSON.stringify(p)).toMatch(/^[\x20-\x7e]*$/);
  });
});
