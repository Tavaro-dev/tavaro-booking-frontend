import { cookies } from "next/headers";
import { ROWS, rowsOf } from "./rows";

/** What a list was asked to show, from its web address: words to look for, the page (counted from 0) and rows on it. `one` reads anything else. */
export async function listAsk(query: Record<string, string | string[] | undefined>) {
  const one = (key: string) => { const v = query[key]; return typeof v === "string" ? v : ""; };
  const page = Math.min(1_000_000, Math.max(1, Math.floor(Number(one("page"))) || 1)) - 1;
  return { one, q: one("q").slice(0, 100), page, per: rowsOf(one("rows") || ((await cookies()).get(ROWS)?.value ?? null)) };
}
