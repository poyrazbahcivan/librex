import "server-only";
import { db } from "./db";
import { CARD_COLS, ftsQuery } from "./queries";
import { ensureWork, searchOpenLibrary } from "./openlibrary";
import { MATCH, normalizeTitle, scoreCandidate, type ImportRow, type Source, type Candidate } from "@/lib/import";
import { slugify } from "@/lib/text";

export type ReportRow = { pending?: ImportRow; line: number; title: string; author: string; status: ImportRow["status"]; rating: number | null; match: "isbn" | "sure" | "probable" | "none"; work_id: string | null; matched_title: string | null; score: number };
export type Report = { source: Source; total: number; imported: number; probable: number; unmatched: number; skipped: number; shelves: number; rows: ReportRow[] };

const REMOTE_BUDGET = 80; // Open Library lookups per import, to stay polite

function localCandidates(row: ImportRow): Candidate[] {
  const q = ftsQuery(`${normalizeTitle(row.title)} ${row.author.split(" ").pop() ?? ""}`) ?? ftsQuery(normalizeTitle(row.title));
  const q2 = ftsQuery(normalizeTitle(row.title));
  const out = new Map<string, Candidate>();
  for (const query of [q, q2]) {
    if (!query) continue;
    const hits = db
      .prepare(`SELECT ${CARD_COLS} FROM works_fts f JOIN works w ON w.rid = f.rowid WHERE works_fts MATCH ? ORDER BY bm25(works_fts, 10.0, 6.0, 1.0) LIMIT 8`)
      .all(query) as Candidate[];
    for (const h of hits) out.set(h.id, h);
  }
  return [...out.values()];
}

export function insertRow(userId: number, workId: string, row: ImportRow) {
  let shelvesMade = 0;
  const ins = db.prepare(
    `INSERT OR IGNORE INTO reading (user_id, work_id, status, rating, progress, started_at, finished_at, review, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const pages = (db.prepare("SELECT pages FROM works WHERE id = ?").pluck().get(workId) as number | null) ?? row.pages ?? 0;
  const updated = row.dateRead ?? row.dateAdded ?? Math.floor(Date.now() / 1000);
  ins.run(userId, workId, row.status, row.rating, row.status === "read" ? pages : 0, row.dateAdded, row.status === "read" ? row.dateRead ?? row.dateAdded : null, row.review, updated);
  for (const name of row.shelves) {
    const slug = slugify(name);
    if (!slug) continue;
    let sid = (db.prepare("SELECT id FROM shelves WHERE user_id = ? AND slug = ?").pluck().get(userId, slug) as number | undefined);
    if (!sid) {
      sid = Number(db.prepare("INSERT INTO shelves (user_id, name, slug) VALUES (?, ?, ?)").run(userId, name.replace(/-/g, " "), slug).lastInsertRowid);
      shelvesMade++;
    }
    db.prepare("INSERT OR IGNORE INTO shelf_items (shelf_id, work_id) VALUES (?, ?)").run(sid, workId);
  }
  return shelvesMade;
}

export async function runImport(userId: number, source: Source, rows: ImportRow[], skipped: number): Promise<{ id: number; report: Report }> {
  let remote = 0;
  const report: ReportRow[] = [];
  for (const row of rows) {
    let workId: string | null = null;
    let match: ReportRow["match"] = "none";
    let score = 0;
    let matchedTitle: string | null = null;

    for (const isbn of row.isbns) {
      workId = (db.prepare("SELECT work_id FROM work_isbns WHERE isbn = ?").pluck().get(isbn) as string | undefined) ?? null;
      if (workId) {
        match = "isbn";
        score = 1;
        break;
      }
    }
    if (!workId) {
      const ranked = localCandidates(row).map((c) => ({ c, s: scoreCandidate(row, c) })).sort((a, b) => b.s - a.s);
      if (ranked[0] && ranked[0].s >= MATCH.probable) {
        workId = ranked[0].c.id;
        score = ranked[0].s;
        match = ranked[0].s >= MATCH.sure ? "sure" : "probable";
        matchedTitle = ranked[0].c.title;
      }
    }
    if ((!workId || match === "probable") && remote < REMOTE_BUDGET) {
      remote++;
      const q = row.isbns[0] ? `isbn:${row.isbns[0]}` : `title:${normalizeTitle(row.title)} author:${row.author}`;
      const docs = await searchOpenLibrary(q, 5);
      const ranked = docs
        .map((d) => ({ d, s: row.isbns[0] ? 1 : scoreCandidate(row, { id: d.key, title: d.title, authors: (d.author_name ?? []).join(", ") }) }))
        .sort((a, b) => b.s - a.s);
      const best = ranked[0];
      if (best && best.s >= MATCH.probable && best.s > score) {
        const id = await ensureWork(best.d.key.replace("/works/", ""), best.d);
        if (id) {
          workId = id;
          score = best.s;
          match = row.isbns[0] ? "isbn" : best.s >= MATCH.sure ? "sure" : "probable";
          matchedTitle = best.d.title;
        }
      }
    }
    if (workId && !matchedTitle) matchedTitle = db.prepare("SELECT title FROM works WHERE id = ?").pluck().get(workId) as string;
    report.push({ pending: !workId || match === "probable" ? row : undefined, line: row.line, title: row.title, author: row.author, status: row.status, rating: row.rating, match, work_id: workId, matched_title: matchedTitle, score: Math.round(score * 100) / 100 });
  }

  // Write everything in one transaction. Existing Librex entries win: an import never overwrites what you logged here.
  let shelvesMade = 0;
  db.transaction(() => {
    rows.forEach((row, i) => {
      const r = report[i];
      if (!r.work_id || r.match === "probable") return;
      shelvesMade += insertRow(userId, r.work_id, row);
    });
  })();

  const summary: Report = {
    source,
    total: rows.length,
    imported: report.filter((r) => r.work_id && r.match !== "probable").length,
    probable: report.filter((r) => r.match === "probable").length,
    unmatched: report.filter((r) => !r.work_id).length,
    skipped,
    shelves: shelvesMade,
    rows: report,
  };
  const id = Number(db.prepare("INSERT INTO imports (user_id, source, report) VALUES (?, ?, ?)").run(userId, source, JSON.stringify(summary)).lastInsertRowid);
  return { id, report: summary };
}
