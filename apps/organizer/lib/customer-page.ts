import { pageOfCustomers } from "@tavaro/core/organizer";
import { listAsk } from "./ask";
import { cleanFilters, FILTERS, guestBook, type Sort, type Stage } from "./customers";
import { guestsOf } from "./events";
import { indiaNow } from "./tickets";

export const SORTS: [Sort, string][] = [["spent", "Spent most"], ["last", "Booked last"], ["often", "Booked most often"], ["name", "Name"]];

/** One page of customers, as asked for in the web address. */
export async function customersOf(query: Record<string, string | string[] | undefined>, all?: { page: number; per: number }) {
  const { one, q, page, per } = { ...(await listAsk(query)), ...all };
  const group = (["back", "once", "quiet", "none"] as const).find((x) => x === one("group")) ?? ("" as "" | Stage);
  const sort = SORTS.find(([x]) => x === one("sort"))?.[0] ?? "spent";
  const only = cleanFilters(Object.fromEntries(FILTERS.map((x) => [x, one(x)])));
  const { rows, order, found, about, ...rest } = await pageOfCustomers({ q, group, sort, page, per, ...only });
  const people = new Map(guestBook(guestsOf(rows), indiaNow()).flatMap((p) => p.list.map((x) => [x.id, p] as const)));
  return { ...rest, found, look: { q, group, sort, page, per, only }, total: group ? found[group] : found.back + found.once + found.quiet + found.none, people: order.map(([id], i) => ({ ...people.get(id)!, about: about[i] })) };
}
