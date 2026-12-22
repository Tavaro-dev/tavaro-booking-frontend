/** Runs each file in migrations/ once, in order. */
import { readdirSync, readFileSync } from "node:fs";
import { db } from "../src/db.ts";

const dir = new URL("../migrations/", import.meta.url);
const sql = db();
await sql.begin(async (tx) => {
  await tx`select pg_advisory_xact_lock(5544)`; // two deploys at once take turns
  await tx`set local client_min_messages = warning`;
  await tx`create table if not exists migrations (name text primary key, ran_at timestamptz not null default now())`;
  const done = new Set((await tx<{ name: string }[]>`select name from migrations`).map((r) => r.name));
  for (const name of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    await tx.unsafe(readFileSync(new URL(name, dir), "utf8"));
    await tx`insert into migrations (name) values (${name})`;
    console.log(`Ran ${name}`);
  }
});
await sql.end();
