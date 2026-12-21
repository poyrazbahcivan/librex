import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { migrations } from "./schema";

export function dbPath() {
  return process.env.LIBREX_DB ?? path.join(process.cwd(), "data", "librex.db");
}

export function openDb(file = dbPath()) {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const d = new Database(file);
  d.pragma("journal_mode = WAL");
  d.pragma("synchronous = NORMAL");
  d.pragma("foreign_keys = ON");
  d.pragma("busy_timeout = 5000");
  migrate(d);
  return d;
}

export function migrate(d: Database.Database) {
  const current = d.pragma("user_version", { simple: true }) as number;
  for (let i = current; i < migrations.length; i++) {
    d.transaction(() => {
      d.exec(migrations[i]);
      d.pragma(`user_version = ${i + 1}`);
    })();
  }
}
