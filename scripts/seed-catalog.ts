// Builds the Librex catalog from Open Library.
// Usage: npm run seed:catalog [-- --per-genre 80]
// Polite by design: one request at a time, ~3 per second, every response cached in data/cache,
// so re-runs are free and an interrupted run resumes where it stopped.
import fs from "node:fs";
import path from "node:path";
import { openDb } from "../lib/server/open-db";
import { GENRES, genresFor } from "../lib/genres";
import { cleanDescription, cleanSubjects } from "../lib/text";
import { indexWork } from "../lib/server/catalog-write";

const UA = "Librex/1.0 (self-hosted reading tracker)";
const CACHE = path.join(process.cwd(), "data", "cache");
const COVERS = path.join(process.cwd(), "data", "covers");
fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(COVERS, { recursive: true });

const perGenre = Number(process.argv[process.argv.indexOf("--per-genre") + 1]) || 80;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastRequest = 0;

type OLDoc = {
  key: string; title: string; subtitle?: string; author_name?: string[]; author_key?: string[];
  first_publish_year?: number; number_of_pages_median?: number; cover_i?: number; ratings_average?: number;
  ratings_count?: number; readinglog_count?: number; subject?: string[]; isbn?: string[];
};
type OLWork = { description?: string | { value: string }; subjects?: string[] };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw JSON from Open Library, narrowed by the callers
async function getJson(url: string, cacheKey: string): Promise<any> {
  const file = path.join(CACHE, cacheKey.replace(/[^a-z0-9_.-]/gi, "_") + ".json");
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = 350 - (Date.now() - lastRequest);
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA } });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) return null;
      const data = await res.json();
      fs.writeFileSync(file, JSON.stringify(data));
      return data;
    } catch (e) {
      console.warn(`retry ${attempt + 1} ${url}: ${(e as Error).message}`);
      await sleep(2000 * (attempt + 1));
    }
  }
  return null;
}

async function getCover(coverId: number) {
  const file = path.join(COVERS, `${coverId}-M.jpg`);
  if (fs.existsSync(file)) return true;
  const res = await fetch(`https://covers.openlibrary.org/b/id/${coverId}-M.jpg`, { headers: { "User-Agent": UA } });
  if (!res.ok) return false;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1500) return false; // Open Library returns a 1x1 gif / tiny image when missing
  fs.writeFileSync(file, buf);
  return true;
}

const FIELDS = [
  "key", "title", "subtitle", "author_name", "author_key", "first_publish_year", "number_of_pages_median",
  "cover_i", "ratings_average", "ratings_count", "readinglog_count", "subject", "isbn", "language",
].join(",");

async function main() {
  const db = openDb();
  const seen = new Set<string>((db.prepare("SELECT id FROM works").pluck().all() as string[]));
  let added = 0;
  for (const genre of GENRES) {
    const q = encodeURIComponent(`subject:"${genre.query}" language:eng`);
    const url = `https://openlibrary.org/search.json?q=${q}&sort=readinglog&limit=${perGenre}&fields=${FIELDS}`;
    const data = await getJson(url, `search_${genre.slug}_${perGenre}`);
    const docs: OLDoc[] = data?.docs ?? [];
    let kept = 0;
    for (const d of docs) {
      const id = String(d.key).replace("/works/", "");
      if (!d.cover_i || !d.author_name?.length || !d.title) continue;
      if ((d.readinglog_count ?? 0) < 25) continue;
      if (seen.has(id)) {
        continue;
      }
      const work: OLWork | null = await getJson(`https://openlibrary.org/works/${id}.json`, `work_${id}`);
      const description = cleanDescription(work?.description);
      if (!(await getCover(d.cover_i!))) continue;
      const subjects = cleanSubjects([...(d.subject ?? []), ...(work?.subjects ?? [])]);
      db.transaction(() => {
        db.prepare(
          `INSERT INTO works (id, title, subtitle, description, first_year, pages, cover_id, ol_rating_avg, ol_rating_count, ol_readers)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          id, d.title, d.subtitle ?? null, description, d.first_publish_year ?? null,
          d.number_of_pages_median ?? null, d.cover_i,
          d.ratings_average ? Math.round(d.ratings_average * 100) / 100 : null,
          d.ratings_count ?? 0, d.readinglog_count ?? 0
        );
        d.author_name!.slice(0, 4).forEach((name: string, i: number) => {
          const aid = d.author_key?.[i] ?? `name:${name}`;
          db.prepare("INSERT OR IGNORE INTO authors (id, name) VALUES (?, ?)").run(aid, name);
          db.prepare("INSERT OR IGNORE INTO work_authors (work_id, author_id, pos) VALUES (?, ?, ?)").run(id, aid, i);
        });
        for (const s of subjects) {
          db.prepare("INSERT OR IGNORE INTO work_subjects (work_id, subject) VALUES (?, ?)").run(id, s);
        }
        for (const g of genresFor(subjects, genre.slug)) {
          db.prepare("INSERT OR IGNORE INTO work_genres (work_id, genre) VALUES (?, ?)").run(id, g);
        }
        for (const isbn of (d.isbn ?? []).filter((x: string) => /^(97[89])?\d{9}[\dX]$/.test(x)).slice(0, 40)) {
          db.prepare("INSERT OR IGNORE INTO work_isbns (isbn, work_id) VALUES (?, ?)").run(isbn, id);
        }
        indexWork(db, id);
      })();
      seen.add(id);
      added++;
      kept++;
    }
    console.log(`${genre.slug.padEnd(20)} kept ${kept} new, total ${seen.size}`);
  }
  console.log(`done: ${added} added, ${seen.size} works in catalog`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
