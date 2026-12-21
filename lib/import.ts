// Parsing and fuzzy matching for Goodreads and StoryGraph exports. Pure: unit-tested in tests/unit/import.test.ts.
import Papa from "papaparse";
import type { Status } from "./types";

export type ImportRow = {
  line: number;
  title: string;
  author: string;
  isbns: string[];
  rating: number | null;
  status: Status;
  dateRead: number | null; // unix seconds
  dateAdded: number | null;
  pages: number | null;
  review: string | null;
  shelves: string[];
};

export type Source = "goodreads" | "storygraph";

const pick = (r: Record<string, string>, ...keys: string[]) => {
  for (const k of keys) if (r[k] !== undefined && r[k].trim() !== "") return r[k].trim();
  return "";
};

/** Goodreads wraps ISBNs as ="9780441013593" to stop Excel mangling them. */
export function cleanIsbn(raw: string): string | null {
  const s = raw.replace(/^="?|"$/g, "").replace(/[^0-9Xx]/g, "").toUpperCase();
  return /^(97[89])?\d{9}[\dX]$/.test(s) ? s : null;
}

export function parseDate(raw: string): number | null {
  if (!raw) return null;
  const m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/.exec(raw.trim());
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  return Number.isFinite(t) ? Math.floor(t / 1000) : null;
}

const STATUS: Record<string, Status> = {
  read: "read",
  "currently-reading": "reading",
  "to-read": "want",
  "did-not-finish": "dnf",
  dnf: "dnf",
  "want-to-read": "want",
};

export function detectSource(headers: string[]): Source | null {
  if (headers.includes("Exclusive Shelf") && headers.includes("Title")) return "goodreads";
  if (headers.includes("Read Status") && headers.includes("Title")) return "storygraph";
  return null;
}

export function parseLibraryCsv(text: string): { source: Source; rows: ImportRow[]; skipped: number } {
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: true });
  const source = detectSource(parsed.meta.fields ?? []);
  if (!source) throw new Error("This does not look like a Goodreads or StoryGraph export. Upload the CSV file exactly as they gave it to you.");
  const rows: ImportRow[] = [];
  let skipped = 0;
  parsed.data.forEach((r, i) => {
    const title = pick(r, "Title");
    if (!title) {
      skipped++;
      return;
    }
    const author = source === "goodreads" ? pick(r, "Author") : pick(r, "Authors").split(",")[0]?.trim() ?? "";
    const isbns = [pick(r, "ISBN13"), pick(r, "ISBN"), pick(r, "ISBN/UID")].map(cleanIsbn).filter(Boolean) as string[];
    const rawRating = Number(pick(r, "My Rating", "Star Rating"));
    // Goodreads uses 0 for "not rated"; StoryGraph allows quarter stars already.
    const rating = rawRating > 0 ? Math.min(5, Math.max(0.25, Math.round(rawRating * 4) / 4)) : null;
    const shelfRaw = (source === "goodreads" ? pick(r, "Exclusive Shelf") : pick(r, "Read Status")).toLowerCase();
    const status = STATUS[shelfRaw] ?? "want";
    const lastRead = source === "goodreads" ? pick(r, "Date Read") : pick(r, "Last Date Read");
    const shelves =
      source === "goodreads"
        ? pick(r, "Bookshelves").split(",").map((s) => s.trim()).filter((s) => s && !STATUS[s] && s.length <= 40)
        : pick(r, "Tags").split(",").map((s) => s.trim()).filter((s) => s && s.length <= 40);
    rows.push({
      line: i + 2,
      title,
      author,
      isbns,
      rating,
      status,
      dateRead: parseDate(lastRead.split("-")[0].trim()),
      dateAdded: parseDate(pick(r, "Date Added")),
      pages: Number(pick(r, "Number of Pages")) || null,
      review: pick(r, "My Review", "Review").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "").slice(0, 10000) || null,
      shelves,
    });
  });
  return { source, rows, skipped };
}

// ---------- fuzzy matching ----------

/** Strips series markers and subtitles: "Leviathan Wakes (The Expanse, #1)" -> "leviathan wakes". */
export function normalizeTitle(t: string): string {
  return t
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s*[([][^)\]]*#\d+[^)\]]*[)\]]\s*/g, " ")
    .replace(/\s*[:;].*$/, "")
    .replace(/^(the|a|an)\s+/, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeAuthor(a: string): string {
  const s = a.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // "Herbert, Frank" -> "frank herbert"
  const flipped = /,/.test(s) && s.split(",").length === 2 ? s.split(",").reverse().join(" ") : s;
  return flipped.replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim();
}

function bigrams(s: string): Map<string, number> {
  const m = new Map<string, number>();
  const t = ` ${s} `;
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    m.set(g, (m.get(g) ?? 0) + 1);
  }
  return m;
}

/** Sørensen-Dice similarity on character bigrams: robust to small typos and word order. 0..1. */
export function dice(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const A = bigrams(a), B = bigrams(b);
  let overlap = 0, total = 0;
  for (const [g, n] of A) overlap += Math.min(n, B.get(g) ?? 0);
  for (const n of A.values()) total += n;
  for (const n of B.values()) total += n;
  return (2 * overlap) / total;
}

/** Author similarity tolerant of initials: "J. R. R. Tolkien" vs "John Ronald Reuel Tolkien" share a surname. */
export function authorScore(a: string, b: string): number {
  const x = normalizeAuthor(a), y = normalizeAuthor(b);
  if (!x || !y) return 0.5; // unknown author: neutral
  const lastX = x.split(" ").pop()!, lastY = y.split(" ").pop()!;
  return Math.max(dice(x, y), lastX === lastY ? 0.9 : 0);
}

export type Candidate = { id: string; title: string; authors: string };

export function scoreCandidate(row: Pick<ImportRow, "title" | "author">, c: Candidate): number {
  const t = dice(normalizeTitle(row.title), normalizeTitle(c.title));
  const a = Math.max(0, ...c.authors.split(",").map((name) => authorScore(row.author, name)));
  return 0.7 * t + 0.3 * a;
}

export const MATCH = { sure: 0.82, probable: 0.6 };
