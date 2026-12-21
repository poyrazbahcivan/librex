import { describe, expect, it } from "vitest";
import { ftsQuery } from "@/lib/server/queries";

describe("ftsQuery", () => {
  it("quotes every term and prefix-matches the last one", () => {
    expect(ftsQuery("harry pot")).toBe('"harry" "pot"*');
  });
  it("cannot be used to inject FTS5 syntax", () => {
    const q = ftsQuery('dune" OR title:* NEAR(x')!;
    expect(q).not.toMatch(/\bOR\b(?=[^"]*$)/);
    for (const part of q.split(" ")) expect(part).toMatch(/^"[^"]*"\*?$/);
  });
  it("returns null for empty or punctuation-only input", () => {
    expect(ftsQuery("")).toBeNull();
    expect(ftsQuery("  ?!  ")).toBeNull();
  });
  it("keeps apostrophes and hyphens inside words, normalises case and width", () => {
    expect(ftsQuery("Ender's GAME")).toBe('"ender\'s" "game"*');
    expect(ftsQuery("ｄｕｎｅ")).toBe('"dune"*');
  });
  it("does not prefix-match a single trailing letter", () => {
    expect(ftsQuery("the a")).toBe('"the" "a"');
  });
  it("caps the number of terms", () => {
    expect(ftsQuery("a b c d e f g h i j k")!.split(" ")).toHaveLength(8);
  });
});
