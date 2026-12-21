import { describe, expect, it } from "vitest";
import { cleanDescription, cleanSubjects, slugify } from "@/lib/text";
import { csvCell } from "@/lib/csv";
import { isValidIsbn } from "@/lib/isbn";
import { genresFor } from "@/lib/genres";

describe("cleanDescription", () => {
  it("strips markdown links and em dashes", () => {
    const out = cleanDescription("A [great](https://x.y) book about a desert planet \u2014 truly a classic.\n----------\nSee also: foo")!;
    expect(out).not.toContain("https://");
    expect(out).not.toContain("\u2014");
    expect(out).toContain("great");
    expect(out).not.toContain("See also");
  });
  it("accepts Open Library's {value} objects and rejects junk", () => {
    const long = "A long enough description of a book for the catalog.";
    expect(cleanDescription({ value: long })).toBe(long);
    expect(cleanDescription("Too short.")).toBeNull();
    expect(cleanDescription(42)).toBeNull();
  });
});

describe("cleanSubjects", () => {
  it("drops machine tags and caps the list", () => {
    const out = cleanSubjects(["Fiction", "nyt:bestseller=2005", "Accessible book", "Protected DAISY", ...Array.from({ length: 30 }, (_, i) => `topic ${i}`)]);
    expect(out).not.toContain("nyt:bestseller=2005");
    expect(out.length).toBeLessThanOrEqual(14);
  });
});

describe("slugify", () => {
  it("makes URL-safe slugs", () => {
    expect(slugify("  Sci-Fi & Fantasy: 2026!  ")).toBe("sci-fi-fantasy-2026");
  });
});

describe("csvCell", () => {
  it("neutralises formula injection", () => {
    expect(csvCell("=HYPERLINK(\"http://evil\")")).toBe(`"'=HYPERLINK(""http://evil"")"`);
    expect(csvCell("+1")).toBe(`"'+1"`);
    expect(csvCell("@SUM(A1)")).toBe(`"'@SUM(A1)"`);
  });
  it("quotes plain values and empties", () => {
    expect(csvCell("Dune")).toBe('"Dune"');
    expect(csvCell(null)).toBe('""');
    expect(csvCell(4.5)).toBe('"4.5"');
  });
});

describe("isValidIsbn", () => {
  it("validates check digits", () => {
    expect(isValidIsbn("9780441013593")).toBe(true);
    expect(isValidIsbn("9780441013594")).toBe(false);
    expect(isValidIsbn("0-441-01359-7")).toBe(true);
    expect(isValidIsbn("080442957X")).toBe(true);
    expect(isValidIsbn("4006381333931")).toBe(false); // EAN that is not a book
  });
});

describe("genresFor", () => {
  it("does not file novels under nonfiction because of a theme", () => {
    expect(genresFor(["science fiction", "ecology", "fantasy fiction"])).toEqual(["fantasy", "science-fiction"]);
  });
  it("does not read 'thoughtcrime' as crime fiction", () => {
    expect(genresFor(["thoughtcrime", "totalitarianism"])).toEqual(["dystopian"]);
  });
});
