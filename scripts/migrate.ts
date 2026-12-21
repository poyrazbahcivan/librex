import { openDb } from "../lib/server/open-db";
const db = openDb();
console.log("Schema version", db.pragma("user_version", { simple: true }));
db.close();
