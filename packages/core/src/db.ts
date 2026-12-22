import postgres from "postgres";

// Kept on globalThis so the dev server's reloads reuse one pool.
const store = globalThis as { tavaroSql?: postgres.Sql };

/** The database. Connects on first use, so a build needs no database. */
export function db(): postgres.Sql {
  if (store.tavaroSql) return store.tavaroSql;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return (store.tavaroSql = postgres(url, { max: 10 }));
}
