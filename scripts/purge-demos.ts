import { openDb } from "../lib/server/open-db";
import { purgeExpiredDemos } from "../lib/server/demo";

const db = openDb();
console.log("Expired demo accounts removed", purgeExpiredDemos(db));
db.close();
