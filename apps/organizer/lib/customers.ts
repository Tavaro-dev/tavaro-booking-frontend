import type { Draft } from "../components/EventBuilder.tsx";
import { CUSTOMERS, type Customer } from "./dummy.ts";
import { holds, peopleOf } from "./guests.ts";
import { daysTo } from "./home.ts";
import { allBookings, type Entry, type Past } from "./orders.ts";

/** Each customer is in one group: came back, booked once, or has not booked for half a year. */
export type Stage = "back" | "once" | "quiet";
export const QUIET = 180;
/** A customer with the same bookings, newest first, as the Bookings page. `count` and `usual` leave out what was refunded or cancelled. */
export type Person = { c: Customer; list: Entry[]; count: number; spent: number; /** People they usually bring, themselves included. */ usual: number; last: string; vip: boolean; stage: Stage };

export function guestBook(d: Draft | null, past: Past, now: string): Person[] {
  const by = Map.groupBy(allBookings(d, past, now), (e) => e.phone);
  return CUSTOMERS.map((c) => {
    const list = by.get(c.phone) ?? [];
    const kept = list.filter(holds);
    const last = list[0]?.at ?? "";
    return {
      c, list, count: kept.length, last, vip: c.tags.includes("VIP"),
      spent: list.filter((e) => e.status === "paid").reduce((n, e) => n + e.total, 0),
      usual: kept.length ? Math.round(kept.reduce((n, e) => n + peopleOf(e), 0) / kept.length) : 0,
      stage: !last || -daysTo(last, now) > QUIET ? "quiet" : kept.length > 1 ? "back" : "once",
    };
  });
}

export type Sort = "spent" | "last" | "often" | "name";
export function findPeople(list: Person[], f: { q: string; group: "" | "vip" | Stage; sort: Sort }): Person[] {
  const look = f.q.trim().toLowerCase();
  return list
    .filter((p) => (!f.group || (f.group === "vip" ? p.vip : p.stage === f.group)) && [p.c.name, p.c.email, p.c.phone, p.c.city].some((v) => v.toLowerCase().includes(look)))
    .sort((a, b) => (f.sort === "name" ? a.c.name.localeCompare(b.c.name) : f.sort === "last" ? b.last.localeCompare(a.last) : f.sort === "often" ? b.count - a.count : b.spent - a.spent));
}

export function ago(at: string, now: string): string {
  const days = -daysTo(at, now);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 60) return `${days} days ago`;
  return `${Math.round(days / 30.4)} months ago`;
}

/** The 12 months that end with this one, as `YYYY-MM`. */
export function yearOf(now: string): string[] {
  const end = Number(now.slice(0, 4)) * 12 + Number(now.slice(5, 7)) - 1;
  return Array.from({ length: 12 }, (_, i) => { const m = end - 11 + i; return `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`; });
}
/** How far along the year a day falls, 0 to 1, with every month the same width. Null before it starts. */
export function along(at: string, months: string[]): number | null {
  const m = months.indexOf(at.slice(0, 7));
  return m < 0 ? null : (m + (Number(at.slice(8, 10)) - 0.5) / 31) / 12;
}
