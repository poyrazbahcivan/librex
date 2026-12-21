import type Database from "better-sqlite3";

// Re-indexes one work in the contentless FTS table. rowid = works.rid.
export function indexWork(db: Database.Database, workId: string) {
  const w = db.prepare("SELECT rid, title, subtitle FROM works WHERE id = ?").get(workId) as
    | { rid: number; title: string; subtitle: string | null }
    | undefined;
  if (!w) return;
  const authors = (db
    .prepare("SELECT a.name FROM work_authors wa JOIN authors a ON a.id = wa.author_id WHERE wa.work_id = ? ORDER BY wa.pos")
    .pluck()
    .all(workId) as string[]).join(" ");
  const subjects = (db.prepare("SELECT subject FROM work_subjects WHERE work_id = ?").pluck().all(workId) as string[]).join(" ");
  db.prepare("DELETE FROM works_fts WHERE rowid = ?").run(w.rid);
  db.prepare("INSERT INTO works_fts (rowid, title, authors, subjects) VALUES (?, ?, ?, ?)").run(
    w.rid,
    [w.title, w.subtitle].filter(Boolean).join(" "),
    authors,
    subjects.replace(/-/g, " ")
  );
}
