/** The first admin, before anyone can sign in to add people:  npm run staff:add -- "Name" email admin */
import { db } from "../src/db.ts";
import { addStaff } from "../src/organizer.ts";

const [name, email, role = "admin"] = process.argv.slice(2);
try {
  console.log(`Added. First password (change it after signing in): ${await addStaff(null, { name, email, role })}`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
await db().end();
