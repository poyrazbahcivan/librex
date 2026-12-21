// Offline CI fixture. Refuse to seed a real catalog.
import { openDb } from "../lib/server/open-db";
import { indexWork } from "../lib/server/catalog-write";
import { existsSync } from "node:fs";

const file = process.env.E2E_DB;
if (!file?.endsWith(".test.db") || existsSync(file)) throw Error("Choose a new *.test.db for E2E_DB");
const db = openDb(file);
db.transaction(() => {
  db.prepare("INSERT INTO authors VALUES (?, ?)").run("OL79034A", "Frank Herbert");
  for (const [id, title, genre] of [
    ["OL893414W", "Dune", "science-fiction"],
    ["OL893461W", "Dune Messiah", "science-fiction"],
    ["OL1W", "Test fixture", "fantasy"],
  ]) {
    db.prepare("INSERT INTO works (id,title,pages,ol_readers) VALUES (?,?,604,?)").run(id, title, title === "Dune" ? 100 : 1);
    db.prepare("INSERT INTO work_authors (work_id,author_id) VALUES (?,?)").run(id, "OL79034A");
    db.prepare("INSERT INTO work_genres VALUES (?,?)").run(id, genre);
    indexWork(db, id);
  }
  db.prepare("INSERT INTO work_isbns VALUES (?,?)").run("9781402523601", "OL893414W");
})();
db.close();
