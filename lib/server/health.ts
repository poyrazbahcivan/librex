import "server-only";
import fs from "node:fs";
import { db } from "./db";
import { dbPath } from "./open-db";
import { searchBooks, catalogStats } from "./queries";

const started = Date.now();

export function health() {
  const t0 = performance.now();
  db.prepare("SELECT 1").get();
  const dbMs = performance.now() - t0;
  const samples = ["dune", "tolkien", "physics", "pride prejudice", "harry pot"].map((q) => searchBooks(q, 10).ms);
  samples.sort((a, b) => a - b);
  let size = 0;
  try {
    size = fs.statSync(dbPath()).size;
  } catch {}
  return {
    ok: true,
    version: process.env.LIBREX_VERSION ?? "dev",
    uptime_s: Math.round((Date.now() - started) / 1000),
    node: process.version,
    sqlite: db.prepare("SELECT sqlite_version()").pluck().get() as string,
    db_ms: Math.round(dbMs * 1000) / 1000,
    search_median_ms: Math.round(samples[2] * 100) / 100,
    db_mb: Math.round((size / 1048576) * 10) / 10,
    catalog: catalogStats(),
    memory_mb: Math.round(process.memoryUsage().rss / 1048576),
  };
}
