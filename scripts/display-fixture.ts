// Writes a real /me/display payload for a fresh demo library, used by the firmware's host tests.
// Run against a COPY of the catalog: LIBREX_DB=/path/to/copy.db node --conditions=react-server --import tsx scripts/display-fixture.ts
import { createDemoUser } from "../lib/server/demo";
import { db } from "../lib/server/db";
import { goalFor, library } from "../lib/server/queries";
import { displayPayload } from "../lib/display";

const created = createDemoUser(db) as unknown;
const uid = typeof created === "number" ? created : (created as { id: number }).id;
const name = db.prepare("SELECT display_name FROM users WHERE id = ?").pluck().get(uid) as string;
const now = new Date();
const g = goalFor(uid, now.getUTCFullYear());
process.stdout.write(JSON.stringify(displayPayload(name, library(uid, "reading"), g.goal, g.done, now), null, 2) + "\n");
