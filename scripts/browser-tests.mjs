import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";

const dir = mkdtempSync(join(tmpdir(), "librex-e2e-"));
const file = join(dir, "catalog.test.db");
const env = { ...process.env, E2E_DB: file, LIBREX_OFFLINE: "1" };
function run(args) {
  const result = spawnSync(process.execPath, args, { env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Test command failed (${result.status})`);
}
try {
  if (process.env.E2E_CATALOG) {
    const db = new Database(process.env.E2E_CATALOG, { readonly: true });
    await db.backup(file);
    db.close();
  } else {
    run(["--import", "tsx", "scripts/test-catalog.ts"]);
  }
  run(["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)]);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
