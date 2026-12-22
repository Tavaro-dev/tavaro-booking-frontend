import type { Draft } from "../components/EventBuilder.tsx";
import { EMPTY } from "./draft.ts";
import * as G from "./guests.ts";
import { okEmail, sampleAnswers } from "./options.ts";
import { eventKey, eventsIn, type Entry } from "./orders.ts";
import { parts, report, REPORTS, span, within, type Id, type Info, type Range, type Report } from "./reports.ts";
import { dayBefore } from "./sales.ts";
import { newTicket, rupees } from "./tickets.ts";

/* ---------- Reports over every event ---------- */

export type AllId = Id | "events" | "guests" | "answers";
const ONE = "The older sample events only have bookings, so they aren't in this report.";
export const ALL: Record<AllId, Info & { note?: string }> = {
  ...REPORTS,
  events: { title: "Sales by event", text: "What each event brought in, with add-ons, GST and refunds.", dates: true, empty: "No events have bookings yet." },
  tickets: { ...REPORTS.tickets, empty: "No events have tickets yet." },
  places: { ...REPORTS.places, empty: "No event is selling tickets now.", note: ONE },
  guests: { title: "Attendee list", text: "Everyone booked or on a guest list, with their contact details.", dates: false, empty: "Nobody is expected yet." },
  answers: { title: "Order form answers", text: "What guests answered to your own questions.", dates: false, empty: "No answers yet. Add questions to an event's order form to start collecting them.", note: ONE },
  arrivals: { ...REPORTS.arrivals, note: ONE },
};
export const isAll = (id: string): id is AllId => Object.hasOwn(ALL, id);

const sum = (list: number[]) => Math.round(list.reduce((n, x) => n + x, 0) * 100) / 100;
/** An older event only has bookings, so its ticket is worked out from them. */
const older = (title: string, rows: Entry[]): Draft => ({ ...EMPTY, title, setup: { ...EMPTY.setup, tickets: rows.length ? [{ ...newTicket("paid"), id: "", name: rows[0].lines[0].name }] : [] } });

/** `event` is a key from `eventsIn`, or empty for all of them. */
export function reportAll(id: AllId, d: Draft | null, list: Entry[], now: string, range: Range, event: string): Report {
  const events = eventsIn(list).filter(([key]) => !event || key === event).map(([key, title]) => {
    const rows = list.filter((r) => eventKey(r) === key);
    return { title, mine: key === "mine", rows, d: key === "mine" ? d! : older(title, rows) };
  });

  if (id === "events") {
    const at = span(range, now);
    const line = (all: { r: Entry; base: number; extras: number; gst: number; total: number }[]) => {
      const kept = all.filter((x) => x.r.status === "paid" || x.r.status === "free");
      const of = (status: G.Row["status"]) => sum(all.filter((x) => x.r.status === status).map((x) => x.total));
      return [kept.length, sum(kept.map((x) => G.countOf(x.r))), sum(kept.map((x) => x.base)), sum(kept.map((x) => x.extras)), sum(kept.map((x) => x.gst)), of("unpaid"), of("refunded"), sum(kept.map((x) => x.total))];
    };
    const all = events.map((e) => ({ title: e.title, priced: e.rows.filter((r) => within(r.at, at)).map((r) => ({ r, ...parts(e.d, r) })) }));
    const tax = all.some((e) => e.priced.some((x) => x.gst));
    return {
      cols: [{ head: "Event" }, { head: "Bookings", as: "num" }, { head: "Tickets", as: "num" }, { head: "Ticket sales, ₹", as: "money", file: true }, { head: "Add-ons, ₹", as: "money" }, { head: "GST, ₹", as: "money", file: !tax }, { head: "Not paid yet, ₹", as: "money" }, { head: "Refunded, ₹", as: "money" }, { head: "Sales, ₹", as: "money" }],
      rows: all.map((e) => [e.title, ...line(e.priced)]).sort((a, b) => Number(b[8]) - Number(a[8])),
      ...(all.length && { foot: ["Total", ...line(all.flatMap((e) => e.priced))] }),
    };
  }
  if (id === "guests") {
    const rows = events.flatMap((e): Report["rows"] => (e.mine
      ? G.door(e.d, now).map((p) => [e.title, p.name, p.email, p.phone, p.code || "Guest list", p.what, p.people])
      : e.rows.filter(G.ticketed).sort((a, b) => a.name.localeCompare(b.name)).map((r) => [e.title, r.name, r.email, r.phone, r.code, r.lines.map((l) => `${l.count} ${l.name}`).join(", "), G.peopleOf(r)])));
    return {
      cols: [{ head: "Event" }, { head: "Guest" }, { head: "Email" }, { head: "Phone", file: true }, { head: "Booking" }, { head: "Ticket or list" }, { head: "People", as: "num" }],
      rows, ...(rows.length && { foot: ["Total", "", "", "", "", "", sum(rows.map((r) => Number(r[6])))] }),
    };
  }
  const mine = events.filter((e) => e.mine);
  if (id === "answers") return {
    cols: [{ head: "Event" }, { head: "Guest" }, { head: "Email", file: true }, { head: "Booking" }, { head: "Question" }, { head: "Answer" }],
    rows: mine.filter((e) => e.d.pub.sample).flatMap((e) => sampleAnswers(e.d, now).flatMap((a) => {
      const r = e.rows.find((x) => x.code === a.code)!; // it has the corrected name and email
      return e.d.options.form.questions.flatMap((q, i) => (a.values[i] ? [[e.title, a.name.startsWith("Guest ") ? a.name : r.name, r.email, a.code, q.text, a.values[i]!]] : []));
    })),
  };

  const each = (id === "places" || id === "arrivals" ? mine : events).map((e) => ({ title: e.title, r: report(id, e.d, now, range, e.rows) }));
  if (!each.length) return { cols: [], rows: [] };
  const cols = each[0].r.cols.map((c, i) => ({ ...c, file: each.every((e) => e.r.cols[i].file) }));
  const rows = each.flatMap((e) => e.r.rows.map((row) => [e.title, ...row]));
  const time = cols.findIndex((c) => c.as === "time") + 1;
  if (time) rows.sort((a, b) => String(b[time]).localeCompare(String(a[time]))); // newest first over all events, like each event's own report
  const feet = each.flatMap((e) => (e.r.foot ? [e.r.foot] : []));
  return { cols: [{ head: "Event" }, ...cols], rows, ...(rows.length && feet.length && { foot: [id === "orders" ? "Paid bookings" : "Total", ...cols.map((c, i) => (c.as === "num" || c.as === "money" ? sum(feet.map((f) => Number(f[i]))) : ""))] }) };
}

/** What a report says in one line, and how it splits. `money` is for the numbers in `shares`. Null when there is nothing to say. */
export type Answer = { say: string; shares: [label: string, n: number][]; money: boolean };
export function answerOf(id: AllId, r: Report): Answer | null {
  const at = (head: string) => r.cols.findIndex((c) => c.head === head);
  const total = (head: string) => sum(r.rows.map((x) => Number(x[at(head)])));
  const by = (label: string, n: string) => [...Map.groupBy(r.rows, (x) => String(x[at(label)]))].map(([k, rows]): [string, number] => [k, sum(rows.map((x) => Number(x[at(n)])))]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const num = (n: number, one: string, many: string) => `${n.toLocaleString("en-IN")} ${n === 1 ? one : many}`;
  const best = (shares: Answer["shares"]): Answer | null => shares.length ? { say: `${shares[0][0]} sold ${shares.length > 1 ? "the most, " : ""}${rupees(shares[0][1])}`, shares, money: true } : null;
  if (!r.rows.length) return null;

  if (id === "events") return best(by("Event", "Sales, ₹"));
  if (id === "tickets") return best(by("Name", "Total, ₹"));
  if (id === "orders") return { say: `${num(r.rows.length, "booking", "bookings")}, ${rupees(Number(r.foot!.at(-1)))} paid`, shares: by("Status", "Total, ₹"), money: true };
  if (id === "channels") {
    const shares = by("Paid by", "Sales, ₹");
    return shares.length ? { say: `${shares[0][0]}: ${Math.round((shares[0][1] / total("Sales, ₹")) * 100)}% of sales`, shares, money: true } : null;
  }
  if (id === "places") return { say: `${num(total("Left"), "ticket", "tickets")} left to sell`, shares: [["Booked", total("Booked")], ["On hold", total("On hold")], ["Left", total("Left")]], money: false };
  if (id === "guests") return { say: `${num(total("People"), "person", "people")} booked or on a list`, shares: by("Event", "People"), money: false };
  if (id === "addons") { const shares = by("Add-on", "How many"); return { say: `${shares[0][0]}${shares.length > 1 ? " sells best," : ":"} ${shares[0][1].toLocaleString("en-IN")} bought`, shares, money: false }; }
  if (id === "answers") return { say: num(r.rows.length, "answer", "answers"), shares: [...Map.groupBy(r.rows, (x) => String(x[at("Question")]))].map(([q, rows]) => [q, rows.length]), money: false };
  return { say: `${total("Arrived").toLocaleString("en-IN")} of ${num(total("Expected"), "person", "people")} arrived`, shares: [["Arrived", total("Arrived")], ["Not here", total("Not here")]], money: false };
}

/* ---------- Scheduled reports ---------- */

// FRONT END ONLY: the plan is kept in this browser and nothing is sent. The backend should send it at 8 am India time.
export type Every = "day" | "week" | "month";
export type Schedule = { id: string; report: AllId; event: string; every: Every; /** 1 is Monday. */ weekday: string; to: string[]; paused: boolean };
export type ScheduleForm = Omit<Schedule, "to"> & { to: string };
export const EVERY: Record<Every, string> = { day: "Every day", week: "Every week", month: "Every month" };
export const COVERS: Record<Every, string> = { day: "the day before", week: "the last 7 days", month: "the month before" };
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const MAX_TO = 10;
export const newSchedule = (report: AllId = "events", event = ""): ScheduleForm => ({ id: "", report, event, every: "week", weekday: "1", to: "", paused: false });

export const readTo = (text: string) => [...new Set(text.split(/[\s,;]+/).filter(Boolean).map((x) => x.toLowerCase()))];
export function checkTo(text: string): string {
  const all = readTo(text);
  const bad = all.find((x) => !okEmail(x));
  return !all.length ? "Enter at least one email address." : bad ? `${bad} isn't a full email address.` : all.length > MAX_TO ? `Up to ${MAX_TO} people can get a report.` : "";
}
/** The next 8 am it is due. */
export function nextSend(s: Pick<Schedule, "every" | "weekday">, now: string): string {
  const due = (day: string) => {
    const at = new Date(`${day}T00:00:00Z`);
    return s.every === "day" || (s.every === "week" ? (at.getUTCDay() || 7) === Number(s.weekday) : at.getUTCDate() === 1);
  };
  let day = now.slice(0, 10);
  while (!due(day) || `${day}T08:00` <= now) day = dayBefore(day, -1);
  return `${day}T08:00`;
}

const KEY = "tavaro-report-schedules";
export const loadSchedules = (): Schedule[] => JSON.parse(localStorage.getItem(KEY) ?? "[]");
export const saveSchedules = (x: Schedule[]) => localStorage.setItem(KEY, JSON.stringify(x));
