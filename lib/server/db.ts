import "server-only";
import { openDb } from "./open-db";

// One connection per server process. better-sqlite3 is synchronous, which is the fastest
// option for a single-node app: no pool, no event-loop hop, queries are microseconds.
const g = globalThis as unknown as { __librexDb?: ReturnType<typeof openDb> };
export const db = g.__librexDb ?? (g.__librexDb = openDb());
