// Tiny SQL console for development: node scripts/sql.cjs "SELECT ..."
const D = require("better-sqlite3");
const db = new D(process.env.LIBREX_DB || "data/librex.db", { readonly: true });
for (const q of process.argv.slice(2)) console.table(db.prepare(q).all());
