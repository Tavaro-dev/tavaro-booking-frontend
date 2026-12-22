import type { Draft } from "../components/EventBuilder.tsx";
import { refundBy, startOf, stateOf, takesMoney } from "./publish.ts";
import { hoursBefore } from "./tickets.ts";

/** The home page's event. Times are India time, `YYYY-MM-DDTHH:mm`. Only `title` and `start` are always known. */
export type Upcoming = { title: string; start: string; end: string; liveAt: string; onSale: string; refundBy: string; sold: number; capacity: number; cover: string; href: string; sample: boolean };

const ms = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
export const daysTo = (at: string, now: string) => Math.round((ms(at) - ms(now)) / 86_400_000);

/** The big figure on the ticket and the words under it. */
export function toGo(start: string, now: string): [string, string] {
  const d = daysTo(start, now);
  if (start <= now) return ["Now", "your event is on"];
  if (d === 0) return ["Today", "is the day"];
  return [d.toLocaleString("en-IN"), d === 1 ? "day to go" : "days to go"];
}

export type Moment = { at: string; title: string; text: string; big?: boolean };
/** What happens when, soonest first. Anything that fell before the event went live is left out. */
export function timeline(e: Upcoming, now: string): Moment[] {
  const weekBefore = hoursBefore(e.start, 7 * 24);
  const all: (Moment | false)[] = [
    !!e.liveAt && (e.liveAt > now
      ? { at: e.liveAt, title: `${e.title} goes live`, text: "People can find the page and share it from this day." }
      : { at: e.liveAt, title: `${e.title} is now live`, text: "Next, send the event link to people you know." }),
    e.onSale > e.liveAt && { at: e.onSale, title: "Tickets go on sale", text: "Tell everyone they can book from today." },
    weekBefore > (e.liveAt || now) && { at: weekBefore, title: "One week to go", text: "Check the guest list and remind people to book." },
    !!e.refundBy && e.refundBy > e.liveAt && { at: e.refundBy, title: "Last day to ask for a refund", text: "After this, guests can't ask for their money back." },
    { at: e.start, title: "Event day", text: "Scan tickets at the door with the scanner app.", big: true },
    { at: `${new Date(ms(e.end || e.start) + 86_400_000).toISOString().slice(0, 10)}T10:00`, title: "Thank your guests", text: "Look at the final numbers and start planning the next one." },
  ];
  return all.filter((x) => x !== false).sort((a, b) => a.at.localeCompare(b.at));
}

/** Tickets sold in the last 7 days and in the 7 before, from daily sales that end today. */
export const weeks = (daily: number[]) => {
  const sum = (a: number[]) => a.reduce((n, v) => n + v, 0);
  return { last: sum(daily.slice(-7)), before: sum(daily.slice(-14, -7)) };
};

/** The event kept in this browser, once it is published and until it ends. */
export function fromDraft(d: Draft, now: string, sold: number, capacity: number): Upcoming | null {
  const start = startOf(d);
  const end = d.endDate ? `${d.endDate}T${d.endTime || "23:59"}` : `${start.slice(0, 10)}T23:59`;
  if (!start || stateOf(d.pub, now) === "draft" || end <= now) return null;
  const seen = d.setup.tickets.filter((t) => !t.hidden).map((t) => t.from);
  return {
    title: d.title.trim(), start, end, liveAt: d.pub.liveAt, onSale: seen.length ? seen.reduce((a, b) => (a < b ? a : b)) : "",
    refundBy: d.pub.refunds === "yes" && takesMoney(d) ? refundBy(d) : "", sold, capacity, cover: d.cover, href: "/events/build?step=dashboard", sample: d.pub.sample,
  };
}
