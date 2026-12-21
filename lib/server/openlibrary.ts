import "server-only";
import fs from "node:fs";
import path from "node:path";
import { db } from "./db";
import { indexWork } from "./catalog-write";
import { cleanDescription, cleanSubjects } from "@/lib/text";
import { genresFor } from "@/lib/genres";
import { bookText, EMBED_MODEL, toBlob } from "./vectors";

// Live Open Library access for books outside the seeded catalog: search fallback, ISBN scans and imports.
// Results are written into our catalog, so each book is fetched from Open Library at most once.
const UA = "Librex/1.0 (self-hosted reading tracker)";
const FIELDS =
  "key,title,subtitle,author_name,author_key,first_publish_year,number_of_pages_median,cover_i,ratings_average,ratings_count,readinglog_count,subject,isbn";

async function ol(url: string): Promise<unknown | null> {
  if (process.env.LIBREX_OFFLINE === "1") return null;
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

type Doc = {
  key: string; title: string; subtitle?: string; author_name?: string[]; author_key?: string[];
  first_publish_year?: number; number_of_pages_median?: number; cover_i?: number; ratings_average?: number;
  ratings_count?: number; readinglog_count?: number; subject?: string[]; isbn?: string[];
};

// Open Library searches take one to three seconds, so repeat queries are answered from memory for an hour.
const searchCache = new Map<string, { at: number; docs: Doc[] }>();
const SEARCH_TTL = 60 * 60_000;

export async function searchOpenLibrary(q: string, limit = 10): Promise<Doc[]> {
  const key = `${limit}:${q.trim().toLowerCase()}`;
  const hit = searchCache.get(key);
  if (hit && Date.now() - hit.at < SEARCH_TTL) return hit.docs;
  const data = (await ol(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=${limit}&fields=${FIELDS}`)) as { docs?: Doc[] } | null;
  const docs = (data?.docs ?? []).filter((d) => d.title && d.author_name?.length);
  // Failed lookups are not cached, so a brief outage does not stick for an hour.
  if (data) {
    if (searchCache.size >= 500) searchCache.delete(searchCache.keys().next().value!);
    searchCache.set(key, { at: Date.now(), docs });
  }
  return docs;
}

const inflight = new Map<string, Promise<string | null>>();

/** Ensures a work exists in our catalog, importing it from Open Library if needed. Returns its id. */
export function ensureWork(id: string, doc?: Doc): Promise<string | null> {
  if (!/^OL\d{1,10}W$/.test(id)) return Promise.resolve(null);
  if (db.prepare("SELECT 1 FROM works WHERE id = ?").get(id)) return Promise.resolve(id);
  if (!inflight.has(id)) inflight.set(id, importWork(id, doc).finally(() => inflight.delete(id)));
  return inflight.get(id)!;
}

async function importWork(id: string, doc?: Doc): Promise<string | null> {
  const [work, found] = await Promise.all([
    ol(`https://openlibrary.org/works/${id}.json`) as Promise<{ title?: string; description?: unknown; subjects?: string[]; covers?: number[] } | null>,
    doc ? Promise.resolve(doc) : searchOpenLibrary(`key:/works/${id}`, 1).then((d) => d[0]),
  ]);
  const d = found;
  if (!work?.title && !d?.title) return null;
  const title = d?.title ?? work!.title!;
  const subjects = cleanSubjects([...(d?.subject ?? []), ...(work?.subjects ?? [])]);
  const cover = d?.cover_i ?? work?.covers?.find((c) => c > 0) ?? null;
  const description = cleanDescription(work?.description);
  db.transaction(() => {
    db.prepare(
      `INSERT OR IGNORE INTO works (id, title, subtitle, description, first_year, pages, cover_id, ol_rating_avg, ol_rating_count, ol_readers, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'import')`
    ).run(
      id, title, d?.subtitle ?? null, description, d?.first_publish_year ?? null, d?.number_of_pages_median ?? null, cover,
      d?.ratings_average ? Math.round(d.ratings_average * 100) / 100 : null, d?.ratings_count ?? 0, d?.readinglog_count ?? 0
    );
    (d?.author_name ?? []).slice(0, 4).forEach((name, i) => {
      const aid = d?.author_key?.[i] ?? `name:${name}`;
      db.prepare("INSERT OR IGNORE INTO authors (id, name) VALUES (?, ?)").run(aid, name);
      db.prepare("INSERT OR IGNORE INTO work_authors (work_id, author_id, pos) VALUES (?, ?, ?)").run(id, aid, i);
    });
    for (const s of subjects) db.prepare("INSERT OR IGNORE INTO work_subjects (work_id, subject) VALUES (?, ?)").run(id, s);
    for (const g of genresFor(subjects)) db.prepare("INSERT OR IGNORE INTO work_genres (work_id, genre) VALUES (?, ?)").run(id, g);
    for (const isbn of (d?.isbn ?? []).filter((x) => /^(97[89])?\d{9}[\dX]$/.test(x)).slice(0, 40))
      db.prepare("INSERT OR IGNORE INTO work_isbns (isbn, work_id) VALUES (?, ?)").run(isbn, id);
    indexWork(db, id);
  })();
  // Embed in the background so the book joins recommendations; the page does not wait for it.
  void embedWork(id, title, d?.subtitle ?? null, (d?.author_name ?? []).join(", "), subjects, description);
  return id;
}

async function embedWork(id: string, title: string, subtitle: string | null, authors: string, subjects: string[], description: string | null) {
  try {
    const { embed } = await import("./embedder");
    const [v] = await embed([bookText({ title, subtitle, authors, genres: "", subjects: subjects.slice(0, 8).join(", "), description })]);
    db.prepare("INSERT OR REPLACE INTO embeddings (work_id, model, vec) VALUES (?, ?, ?)").run(id, EMBED_MODEL, toBlob(v));
  } catch {
    // The model is optional at runtime; the book still works without a vector.
  }
}

/** Looks up an ISBN on Open Library and imports its work. */
export async function importByIsbn(isbn: string): Promise<string | null> {
  const clean = isbn.replace(/[^0-9X]/gi, "").toUpperCase();
  if (!/^(97[89])?\d{9}[\dX]$/.test(clean)) return null;
  const docs = await searchOpenLibrary(`isbn:${clean}`, 1);
  const d = docs[0];
  if (!d) return null;
  const id = String(d.key).replace("/works/", "");
  const out = await ensureWork(id, d);
  if (out) db.prepare("INSERT OR IGNORE INTO work_isbns (isbn, work_id) VALUES (?, ?)").run(clean, out);
  return out;
}

export function coverDir() {
  const dir = process.env.LIBREX_COVERS ?? path.join(process.cwd(), "data", "covers");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
