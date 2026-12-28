import type { Guest } from "./events.ts";
import { daysTo } from "./home.ts";

/** Each customer is in one group: came back, booked once, has not booked for half a year, or has nothing left that went ahead. */
export type Stage = "back" | "once" | "quiet" | "none";
const QUIET = 180;
export type Visit = Guest & { event: string; eventId: string };
/** A customer with every booking, newest first. `count`, `spent`, `usual` and `last` leave out what was refunded. `id` is their first booking's. Times are India time, money is in paise. */
export type Person = { id: string; name: string; email: string; phone: string; city: string; joined: string; list: Visit[]; count: number; spent: number; /** People they usually bring, themselves included. */ usual: number; last: string; stage: Stage };

/** One person for each email. Without one the phone decides, and without either a booking stands alone. */
export function guestBook(bookings: Visit[], now: string): Person[] {
  const newest = [...bookings].sort((a, b) => b.paid.localeCompare(a.paid));
  return [...Map.groupBy(newest, (x) => x.email.toLowerCase() || x.phone || x.id).values()].map((list): Person => {
    const kept = list.filter((x) => x.status === "paid");
    const last = kept[0]?.paid ?? "";
    const first = list.at(-1)!;
    return {
      id: first.id, joined: first.paid, list, last, name: list[0].name, email: list[0].email, phone: list[0].phone, city: list.find((x) => x.city)?.city ?? "",
      count: kept.length, spent: kept.reduce((n, x) => n + x.total, 0), usual: Math.round(kept.reduce((n, x) => n + x.people, 0) / (kept.length || 1)),
      stage: !last ? "none" : -daysTo(last, now) > QUIET ? "quiet" : kept.length > 1 ? "back" : "once",
    };
  });
}

export const HABITS = { came: "Came to an event", missed: "Booked but didn't come", offer: "Used an offer or code", news: "Wants news and offers" } as const;
/** The ways to narrow customers down, by their name in the web address. */
export const FILTERS = ["event", "city", "min", "from", "to", "label", "habit"] as const;
export type Only = Partial<Record<(typeof FILTERS)[number], string>>;

/** Filters from the web address, without the empty ones and those the booking system would refuse. */
export function cleanFilters(given: Only): Only {
  const day = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
  const ok: Record<keyof Only, (v: string) => boolean> = {
    event: (v) => v.length <= 200, city: (v) => v.length <= 100, label: (v) => v.length <= 30, min: (v) => /^\d{1,8}$/.test(v) && Number(v) > 0, from: day, to: day, habit: (v) => Object.hasOwn(HABITS, v),
  };
  return Object.fromEntries(Object.entries(given).filter(([k, v]) => v && ok[k as keyof Only]?.(v)));
}

export type Sort = "spent" | "last" | "often" | "name";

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
