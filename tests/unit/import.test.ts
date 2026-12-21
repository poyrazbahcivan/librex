import { describe, expect, it } from "vitest";
import { cleanIsbn, dice, normalizeAuthor, normalizeTitle, parseDate, parseLibraryCsv, scoreCandidate, MATCH } from "@/lib/import";

const GOODREADS = `Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Average Rating,Publisher,Binding,Number of Pages,Year Published,Original Publication Year,Date Read,Date Added,Bookshelves,Bookshelves with positions,Exclusive Shelf,My Review,Spoiler,Private Notes,Read Count,Owned Copies
234225,"Dune (Dune, #1)",Frank Herbert,"Herbert, Frank",,"=""0441013597""","=""9780441013593""",5,4.27,Ace,Paperback,658,2005,1965,2024/03/02,2024/01/10,"favorites, sci-fi","favorites (#1)",read,"Spice.<br/>Worms.",,,1,0
1,"Leviathan Wakes (The Expanse, #1)",James S.A. Corey,"Corey, James S.A.",,"=""""","=""""",0,4.2,Orbit,Paperback,561,2011,2011,,2024/05/01,,,currently-reading,,,,0,0
2,,Nobody,,,,,0,0,,,,,,,,,,to-read,,,,0,0
`;

const STORYGRAPH = `Title,Authors,Contributors,ISBN/UID,Format,Read Status,Date Added,Last Date Read,Dates Read,Read Count,Moods,Pace,Character- or Plot-Driven?,Strong Character Development?,Loveable Characters?,Diverse Characters?,Flawed Characters?,Star Rating,Review,Content Warnings,Content Warning Description,Tags,Owned?
Piranesi,Susanna Clarke,,9781635575637,hardcover,read,2024/02/01,2024/02/20,2024/02/14-2024/02/20,1,mysterious,medium,,,,,,4.75,Haunting.,,,"wonder, comfort",No
`;

describe("parseLibraryCsv", () => {
  it("reads a Goodreads export", () => {
    const r = parseLibraryCsv(GOODREADS);
    expect(r.source).toBe("goodreads");
    expect(r.skipped).toBe(1);
    expect(r.rows).toHaveLength(2);
    const dune = r.rows[0];
    expect(dune.isbns).toEqual(["9780441013593", "0441013597"]);
    expect(dune.rating).toBe(5);
    expect(dune.status).toBe("read");
    expect(dune.shelves).toEqual(["favorites", "sci-fi"]);
    expect(dune.review).toBe("Spice.\nWorms.");
    expect(new Date(dune.dateRead! * 1000).toISOString().slice(0, 10)).toBe("2024-03-02");
    expect(r.rows[1]).toMatchObject({ status: "reading", rating: null, isbns: [] });
  });
  it("reads a StoryGraph export with quarter stars", () => {
    const r = parseLibraryCsv(STORYGRAPH);
    expect(r.source).toBe("storygraph");
    expect(r.rows[0]).toMatchObject({ title: "Piranesi", author: "Susanna Clarke", rating: 4.75, status: "read", shelves: ["wonder", "comfort"] });
  });
  it("handles a byte-order mark", () => {
    expect(parseLibraryCsv("\uFEFF" + STORYGRAPH).source).toBe("storygraph");
  });
  it("rejects other files with a helpful message", () => {
    expect(() => parseLibraryCsv("name,age\nx,1\n")).toThrow(/Goodreads or StoryGraph/);
  });
});

describe("helpers", () => {
  it("cleans Goodreads ISBN wrappers and rejects junk", () => {
    expect(cleanIsbn('="9780441013593"')).toBe("9780441013593");
    expect(cleanIsbn('=""')).toBeNull();
    expect(cleanIsbn("12345")).toBeNull();
  });
  it("parses dates or returns null", () => {
    expect(parseDate("")).toBeNull();
    expect(parseDate("not a date")).toBeNull();
    expect(parseDate("2024-1-5")).not.toBeNull();
  });
  it("normalises titles: series markers, subtitles, articles, accents", () => {
    expect(normalizeTitle("Leviathan Wakes (The Expanse, #1)")).toBe("leviathan wakes");
    expect(normalizeTitle("The Hobbit: or There and Back Again")).toBe("hobbit");
    expect(normalizeTitle("Les Misérables")).toBe("les miserables");
  });
  it("normalises author order", () => {
    expect(normalizeAuthor("Herbert, Frank")).toBe("frank herbert");
  });
  it("dice similarity", () => {
    expect(dice("dune", "dune")).toBe(1);
    expect(dice("dune", "")).toBe(0);
    expect(dice("the name of the wind", "name of the wind")).toBeGreaterThan(0.8);
  });
});

describe("scoreCandidate", () => {
  const row = { title: "Harry Potter and the Sorcerer's Stone (Harry Potter, #1)", author: "J.K. Rowling" };
  it("accepts the right book despite series markers and initials", () => {
    expect(scoreCandidate(row, { id: "x", title: "Harry Potter and the Sorcerer's Stone", authors: "J. K. Rowling" })).toBeGreaterThanOrEqual(MATCH.sure);
  });
  it("does not confuse a different book in the same series", () => {
    expect(scoreCandidate(row, { id: "y", title: "Harry Potter and the Chamber of Secrets", authors: "J. K. Rowling" })).toBeLessThan(MATCH.sure);
  });
  it("rejects a same-title book by a different author", () => {
    const s = scoreCandidate({ title: "Emma", author: "Jane Austen" }, { id: "z", title: "Emma", authors: "Kazuo Ishiguro" });
    expect(s).toBeLessThan(MATCH.sure);
  });
});
