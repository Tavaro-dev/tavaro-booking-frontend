import { listUnpaid, pageOfBookings, type Unpaid } from "@tavaro/core/organizer";
import { listAsk } from "./ask";
import { guestsOf, type Guest } from "./events";
import { timeLeft } from "./phone";
import { indiaAt, indiaNow } from "./tickets";

export const TABS = ["paid", "waiting", "unfinished", "asked", "refund_due", "refunded", "cancelled"] as const;
export type Tab = "all" | (typeof TABS)[number];
export type Booked = Guest & { event: string; eventId: string };
/** Someone who still has to pay. `at` is their date, `left` null without a time to pay by. */
export type Hold = Unpaid & { at: string; left: { text: string; soon: boolean } | null };

/** Which bookings a web address asks for. */
export async function bookingsAsk(query: Record<string, string | string[] | undefined>) {
  const { one, q, page, per } = await listAsk(query);
  return { q, page, per, tab: TABS.find((x) => x === one("status")) ?? "all" as Tab, full: one("view") === "full", at: Number.isNaN(Date.parse(one("at"))) ? "" : one("at"), add: one("add") === "1" };
}

/** What the bookings pages show, for one event or for all of them. */
export async function bookingsFor(event: string | null, { q, page, per, tab, at, full }: Awaited<ReturnType<typeof bookingsAsk>>) {
  const look = { q, per, at: event ? at : "", order: event ? "date" as const : "newest" as const };
  const status = tab === "all" || tab === "waiting" ? undefined : tab;
  const [asked, unpaid] = await Promise.all([pageOfBookings(event, { ...look, page, status }), listUnpaid()]);
  const left = !status || asked.sums[status] > 0; // the last refund can be marked as sent while its tab is open
  const found = left ? asked : await pageOfBookings(event, look);
  const holds = unpaid.flatMap((h): Hold[] => (h.startsAt && (!event || h.eventId === event) ? [{ ...h, at: indiaAt(Date.parse(h.startsAt)), left: h.payBy ? timeLeft(h.payBy) : null }] : []));
  return { found: { ...found, rows: guestsOf(found.rows) }, holds, look: { q, per, full, at: look.at, tab: left ? tab : "all" as Tab }, now: indiaNow() };
}
export type Shown = Awaited<ReturnType<typeof bookingsFor>>;
