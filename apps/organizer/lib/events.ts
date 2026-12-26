import type { Draft } from "../components/EventBuilder.tsx";
import type { Booking } from "@tavaro/core/organizer";
import { GUESTS_READY } from "@tavaro/core/rules";
import { allPlaces, datesOf, endOf } from "./dates.ts";
import { totals } from "./guests.ts";
import { daysTo } from "./home.ts";
import { blockers, startOf, stateOf } from "./publish.ts";
import { indiaAt, showTime } from "./tickets.ts";

/** One event on the Events page. `start` is India time, `YYYY-MM-DDTHH:mm`, or empty. Revenue is in paise. */
export type Row = {
  id: string; title: string; status: "draft" | "published" | "cancelled"; start: string; /** Every date is over, or none was set. */ past: boolean; /** Set while it is published but not live yet. */ liveAt: string;
  sold: number; capacity: number; revenue: number; refundsDue: number; href: string; /** Opens it in the event builder. Unset once it is cancelled. */ edit?: string; bookings: string; sample: boolean; /** Who runs it, when that was chosen. */ by?: string; /** How many dates it has, when it repeats. */ dates?: number; /** Shortcuts into the event. Only pages that work for it are listed. */ menu: Shortcut[];
};
export type Shortcut = [label: string, href: string];
export type Filter = "all" | "published" | "draft" | "past" | "cancelled";
export type Sort = "date" | "booked" | "revenue";

const kindOf = (e: Row): Exclude<Filter, "all"> => (e.status !== "published" ? e.status : e.past ? "past" : "published");
export const inFilter = (e: Row, f: Filter) => f === "all" || kindOf(e) === f;

const ORDER = ["published", "draft", "past", "cancelled"];
const HEADS = { draft: "Drafts", past: "Past or no date", cancelled: "Cancelled" };
const monthOf = (at: string) => new Date(`${at}:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", month: "long", year: "numeric" });

/** Rows under a heading each: coming events by month, then drafts, past and cancelled. Other orders make one list without a heading. */
export function arrange(events: Row[], filter: Filter, q: string, sort: Sort): [string, Row[]][] {
  const list = events.filter((e) => inFilter(e, filter) && e.title.toLowerCase().includes(q.trim().toLowerCase()));
  if (!list.length) return [];
  if (sort !== "date") return [["", list.sort((a, b) => (sort === "booked" ? b.sold - a.sold : b.revenue - a.revenue))]];
  const rank = (e: Row) => ORDER.indexOf(kindOf(e));
  list.sort((a, b) => rank(a) - rank(b) || (kindOf(a) === "past" ? b.start.localeCompare(a.start) : (a.start || "9").localeCompare(b.start || "9")));
  const head = (e: Row) => { const kind = kindOf(e); return kind === "published" ? monthOf(e.start) : HEADS[kind]; };
  return [...Map.groupBy(list, head)];
}

export function away(start: string, now: string): string {
  const d = daysTo(start, now);
  return start <= now ? "on now" : d === 0 ? "today" : d === 1 ? "tomorrow" : `in ${d.toLocaleString("en-IN")} days`;
}

/** An event in the booking system: its bookings, then the parts of its page. */
export function siteMenu(id: string, status: Row["status"]): Shortcut[] {
  const page = `/events/${id}`;
  const all: (Shortcut | false)[] = [
    status !== "draft" && ["Bookings and attendees", `${page}/bookings`],
    status !== "draft" && ["Answers", `${page}?tab=answers`],
    GUESTS_READY && status !== "cancelled" && ["Guest lists", `${page}/guest-lists`],
    ["Dates", `${page}?tab=dates`], ["Tickets", `${page}?tab=tickets`],
    status !== "cancelled" && ["Order form", `${page}?tab=form`],
    status !== "cancelled" && ["Event details", `${page}?tab=details`],
  ];
  return all.filter((x) => x !== false);
}

/** An event made in the builder. A draft lists only the steps it has reached. */
function builderMenu(d: Draft, now: string, live: boolean): Shortcut[] {
  const page = "/events/build";
  if (live) return [["Dashboard", `${page}?step=dashboard`], ["Edit event page", page], ["Edit tickets", `${page}?step=tickets`], ["Promotions", `${page}?step=tickets&tab=promotions`], ["Attendee list", `${page}?step=guests&tab=attendees`], ["Check-in", `${page}?step=guests&tab=checkin`], ["Reports", `${page}?step=reports`], ["Preview event page", `${page}?step=dashboard&preview=1`]];
  const tickets = d.setup.tickets.length > 0;
  const ready = blockers(d, now).every((x) => x.step !== "page" || x.at === "cover");
  const all: (Shortcut | false)[] = [["Edit event page", page], (ready || tickets) && [tickets ? "Edit tickets" : "Add tickets", `${page}?step=tickets`], tickets && ["Publish", `${page}?step=publish`], ["Preview event page", `${page}?preview=1`]];
  return all.filter((x) => x !== false);
}

/** The event kept in this browser, once it has a name or a date. One in the booking system is listed from there instead. */
export function ofDraft(d: Draft, now: string): Row | null {
  const start = startOf(d, now);
  if (!d.title.trim() && !start) return null;
  const state = stateOf(d.pub, now);
  const live = state !== "draft";
  const sum = live ? totals(d, now) : { people: 0, sales: 0 };
  return {
    id: "mine", by: d.pub.organizer, title: d.title.trim() || "Untitled event", status: live ? "published" : "draft", start, past: !start || endOf(d) <= now, liveAt: state === "scheduled" ? d.pub.liveAt : "",
    sold: sum.people, capacity: allPlaces(d), dates: datesOf(d).length, revenue: Math.round(sum.sales * 100), refundsDue: 0, href: live ? "/events/build?step=dashboard" : "/events/build", edit: "/events/build", bookings: "/events/build?step=guests&tab=bookings", sample: live && d.pub.sample, menu: builderMenu(d, now, live),
  };
}

const bit = (at: string, o: Intl.DateTimeFormatOptions) => new Date(`${at}:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", ...o });
/** A date in the pieces a page sets in different sizes. */
export const dateParts = (at: string) => ({ day: bit(at, { day: "numeric" }), month: bit(at, { month: "long", year: "numeric" }), weekday: bit(at, { weekday: "long" }), time: showTime(at).split(", ").at(-1)! });

/** A booking for the browser: `at` and `paid` are India time, `YYYY-MM-DDTHH:mm`. */
export type Guest = Omit<Booking, "startsAt" | "paidAt"> & { at: string; paid: string };
export const guestsOf = <B extends Booking>(list: B[]) => list.map(({ startsAt, paidAt, ...x }) => ({ ...x, at: indiaAt(startsAt.getTime()), paid: indiaAt(paidAt.getTime()) }));

/** "Couple Ticket × 1, Single Ticket × 2" as people say it: "1 Couple Ticket, 2 Single Ticket". */
export const ticketsText = (list: string) => list.replace(/(^|, )(.+?) × (\d+)(?=, |$)/g, "$1$3 $2");
