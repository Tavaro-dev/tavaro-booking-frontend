import type { Draft } from "../components/EventBuilder.tsx";
import { CUSTOMERS } from "./dummy.ts";
import * as G from "./guests.ts";
import { stateOf } from "./publish.ts";
import { hoursBefore } from "./tickets.ts";

// DUMMY DATA: bookings for every event. The event built in this browser brings its own, and the older ones come from the sample customers. Swap both for one API call later.

/** What was changed on the older bookings. The built event keeps its own changes, so its pages always agree with this one. */
export type Past = Pick<G.Guests, "edits" | "sent"> & { refunded: string[]; refundedAt: Record<string, string> };
export const EMPTY_PAST: Past = { edits: {}, sent: {}, refunded: [], refundedAt: {} };
export const PAST_KEY = "tavaro-past-bookings";

/** `mine`: from the event kept in this browser. */
export type Entry = G.Row & { event: string; mine: boolean };
export const customerOf = (phone: string) => CUSTOMERS.find((c) => c.phone === phone)?.id;

export function allBookings(d: Draft | null, past: Past, now: string): Entry[] {
  const mine = d && stateOf(d.pub, now) !== "draft" ? G.bookings(d, now).map((r): Entry => ({ ...r, event: d.title.trim() || "Untitled event", mine: true })) : [];
  const older = CUSTOMERS.flatMap((c) => c.bookings.map((b, i): Entry => {
    const code = `TV-${3000 + Number(c.id) * 10 + i}`;
    const total = b.paid / 100;
    return {
      code, kind: "online", event: b.event, mine: false, name: past.edits[code]?.name ?? c.name, email: past.edits[code]?.email ?? c.email, phone: c.phone, at: `${b.when}T${10 + ((Number(c.id) + i) % 10)}:${10 + Number(c.id)}`,
      lines: [{ ticket: "", name: "General Admission", count: b.people, admits: 1, price: total / b.people }], extras: [], total, status: b.status === "refunded" || past.refunded.includes(code) ? "refunded" : "paid", pay: "Paid online", on: "",
    };
  }));
  return [...mine, ...older].sort((a, b) => b.at.localeCompare(a.at));
}
/** Two events can share a name, so the built one has its own key. */
export const eventKey = (e: Entry) => (e.mine ? "mine" : e.event);
export const eventsIn = (list: Entry[]): [string, string][] => [...new Map(list.map((e) => [eventKey(e), e.event]))];

export type Find = { q: string; event: string; days: string; status: "" | "paid" | "free" | "unpaid" | "over"; sort: G.Look["sort"]; /** Only what was booked from one day to another, both included. */ span?: Span };
export type Span = { from: string; to: string };
const within = (e: Entry, s: Span) => e.at.slice(0, 10) >= s.from && e.at.slice(0, 10) <= s.to;
export const findEntries = (list: Entry[], f: Find, now: string) =>
  G.findRows(list, { q: f.q, type: "all", days: f.days, sort: f.sort }, now).filter((e) => (!f.span || within(e, f.span)) && (!f.event || eventKey(e) === f.event) && (!f.status || (f.status === "over" ? !G.holds(e) : e.status === f.status)));
export const sumOf = (list: Entry[]) => {
  const kept = list.filter(G.holds);
  const money = (status: G.Row["status"]) => list.filter((e) => e.status === status).reduce((n, e) => n + e.total, 0);
  return { bookings: kept.length, people: kept.reduce((n, e) => n + G.peopleOf(e), 0), sales: money("paid"), refunds: money("refunded") };
};

/** How many were booked in each part of the time: a bar for each day, for each week once there are too many days, and for each month over all time. */
export function barsOf(list: Entry[], days: string, now: string): (Span & { n: number })[] {
  const back = (n: number) => hoursBefore(`${now.slice(0, 10)}T00:00`, n * 24).slice(0, 10);
  const spans: Span[] = [];
  if (days) {
    const n = Number(days);
    const step = n > 31 ? 7 : 1;
    for (let i = Math.ceil(n / step) - 1; i >= 0; i--) spans.push({ from: back(Math.min((i + 1) * step, n) - 1), to: back(i * step) });
  } else {
    const first = list.reduce((x, e) => (e.at < x ? e.at : x), now);
    for (let y = Number(first.slice(0, 4)), m = Number(first.slice(5, 7)); ; m === 12 ? (y++, m = 1) : m++) {
      const month = `${y}-${String(m).padStart(2, "0")}`;
      if (month > now.slice(0, 7)) break;
      spans.push({ from: `${month}-01`, to: `${month}-31` });
    }
  }
  return spans.map((s) => ({ ...s, n: list.filter((e) => within(e, s)).length }));
}
