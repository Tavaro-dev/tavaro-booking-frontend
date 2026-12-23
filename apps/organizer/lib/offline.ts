import type { Draft } from "../components/EventBuilder.tsx";
import { CUSTOMERS } from "./dummy.ts";
import { datesOf, lastStart, repeats, startAt } from "./dates.ts";
import { sampleOrders, sums } from "./sales.ts";
import { waysOn, withTax, type Way } from "./tax.ts";
import * as T from "./tickets.ts";

// DUMMY DATA: made-up bookings that guests pay for offline. Swap `offlineBookings` for the API later; the rules stay.
export type Status = "unpaid" | "late" | "paid" | "cancelled";
export type Booking = { code: string; on: string; name: string; email: string; phone: string; at: string; way: Way; ticket: string; ticketName: string; count: number; people: number; total: number; due: string; status: Status; paidAt: string };

/** Income tax rules: nobody may take this much in cash from one person for one event. */
export const CASH_LIMIT = 200_000;

/** Paying at the venue is due when the event starts. Anything else is due after the days the organizer set, and never later than the start. */
export function dueAt(way: Way, at: string, days: string, start: string): string {
  if (way === "venue") return start;
  const due = T.hoursBefore(at, -24 * (Number(days) || 1));
  return start && start < due ? start : due;
}
/** Only bookings paid ahead can run out of time. A guest at the door can still pay. */
export const statusOf = (way: Way, due: string, now: string, paid: boolean, cancelled: boolean): Status => (cancelled ? "cancelled" : paid ? "paid" : way !== "venue" && !!due && due <= now ? "late" : "unpaid");

const AGO = [5, 20, 31, 47, 64, 100, 170, 230]; // hours since each booking was made
/** The same event always gives the same bookings, in the places the online ones left free. */
export function offlineBookings(d: Draft, now: string): Booking[] {
  const o = d.options.offline;
  const ways = waysOn(o);
  const s = d.setup;
  const tickets = s.tickets.filter((t) => t.kind === "paid" && !t.hidden && (o.all || o.to.includes(t.id)));
  if (!ways.length || !tickets.length) return [];
  const dates = datesOf(d);
  // Counted before refunds, so refunding someone online never changes this list. ponytail: section limits are not checked, the server will.
  const online = sums(sampleOrders(d, now));
  let free = T.capacity(s) - online.people;
  const left = Object.fromEntries(tickets.map((t) => [t.id, Number(t.quantity) - T.heldOf(s, t.id) - (online.sold[t.id] ?? 0)]));
  return AGO.flatMap((ago, i) => {
    const t = tickets[i % tickets.length];
    const { way } = ways[(i + Math.floor(i / ways.length)) % ways.length];
    const count = Math.min(Math.max(Number(t.min), 1 + (i % 3)), Number(t.max));
    const people = count * Number(t.admits);
    if (count > left[t.id] || people > free) return [];
    left[t.id] -= count;
    free -= people;
    const code = `TV-${6100 + i * 7}`;
    const who = CUSTOMERS[(i * 3 + 1) % CUSTOMERS.length];
    const at = T.hoursBefore(now, ago);
    const on = dates[i % dates.length] ?? "";
    const due = dueAt(way, at, o.days, on && startAt(d, on));
    return [{ code, on: repeats(d) ? on : "", name: who.name, email: who.email, phone: who.phone, at, way, ticket: t.id, ticketName: t.name, count, people, total: count * withTax(d.options.tax, t, T.shownPrice(t, s, lastStart(d), now)).total, due, status: statusOf(way, due, now, !!o.paid[code], o.cancelled.includes(code)), paidAt: o.paid[code] ?? "" }];
  });
}

export const owed = (list: Booking[], status: Status) => list.filter((x) => x.status === status).reduce((n, x) => n + x.total, 0);
