import type { Draft } from "../components/EventBuilder.tsx";
import { CUSTOMERS } from "./dummy.ts";
import { datesOf } from "./dates.ts";
import * as G from "./guests.ts";
import { dayBefore } from "./sales.ts";
import { withTax } from "./tax.ts";
import * as T from "./tickets.ts";

/* ---------- Dates ---------- */

export type Range = { days: "" | "1" | "7" | "30" | "90" | "custom"; from: string; to: string };
export const ALL_TIME: Range = { days: "", from: "", to: "" };
export const RANGES: [Range["days"], string][] = [["", "All time"], ["1", "Today"], ["7", "Last 7 days"], ["30", "Last 30 days"], ["90", "Last 90 days"], ["custom", "Choose dates"]];
/** First and last day, both counted. An empty side has no limit. */
export const span = (r: Range, now: string): { from: string; to: string } => (r.days === "custom" ? { from: r.from, to: r.to } : { from: r.days ? dayBefore(now.slice(0, 10), Number(r.days) - 1) : "", to: "" });
export const rangeProblem = (r: Range) => (r.days === "custom" && r.from && r.to && r.from > r.to ? "The first date is after the last one." : "");
export const within = (at: string, { from, to }: { from: string; to: string }) => { const day = at.slice(0, 10); return (!from || day >= from) && (!to || day <= to); };

/* ---------- Reports ---------- */

/** `file` columns are only in the download, to keep the page readable. */
export type Col = { head: string; as?: "num" | "money" | "time"; file?: boolean };
export type Report = { cols: Col[]; rows: (string | number)[][]; foot?: (string | number)[] };
export type Id = "orders" | "channels" | "tickets" | "places" | "addons" | "arrivals";
export type Info = { title: string; text: string; dates: boolean; empty: string };
export const REPORTS: Record<Id, Info> = {
  orders: { title: "Bookings report", text: "Who booked, and what makes up each total.", dates: true, empty: "No bookings in these dates." },
  channels: { title: "How people paid", text: "Sales online, offline and added by you, for each way to pay.", dates: true, empty: "No bookings in these dates." },
  tickets: { title: "Sales by ticket", text: "What each ticket and add-on brought in, with GST and refunds.", dates: true, empty: "This event has no tickets yet." },
  places: { title: "Tickets left", text: "How many of each ticket are sold, on hold and still free.", dates: false, empty: "This event has no tickets yet." },
  addons: { title: "Add-ons", text: "Who bought parking, food or anything else extra.", dates: true, empty: "Nobody bought an add-on in these dates." },
  arrivals: { title: "Arrivals", text: "How many people came, for each ticket and guest list.", dates: false, empty: "Nobody is expected yet." },
};
export const isReport = (tab: string): tab is Id => Object.hasOwn(REPORTS, tab);

const paise = (n: number) => Math.round(n * 100) / 100;
const add = (list: number[]) => paise(list.reduce((n, x) => n + x, 0));
const names = (list: { count: number; name: string }[]) => list.map((l) => `${l.count} ${l.name}`).join(", ");
const CHANNEL: Record<G.Kind, string> = { online: "Online", offline: "Offline", added: "Added by you" };

/** One ticket line split into its price and GST. Online prices are kept before GST, offline ones after it, and money taken by hand is left as typed. */
export function split(d: Draft, r: G.Row, l: G.Row["lines"][number]): { base: number; gst: number; total: number } {
  const t = d.setup.tickets.find((x) => x.id === l.ticket);
  if (!t || r.kind === "added") return { base: l.count * l.price, gst: 0, total: l.count * l.price };
  const s = withTax(r.kind === "offline" ? { ...d.options.tax, mode: "include" } : d.options.tax, t, l.price);
  return { base: paise(l.count * s.base), gst: paise(l.count * s.gst), total: paise(l.count * s.total) };
}
export function parts(d: Draft, r: G.Row) {
  const lines = r.lines.map((l) => split(d, r, l));
  const extras = add(r.extras.map((x) => x.count * x.price));
  return { base: add(lines.map((x) => x.base)), gst: add(lines.map((x) => x.gst)), extras, total: add([...lines.map((x) => x.total), extras]) };
}
const done = (r: G.Row) => r.status === "paid" || r.status === "free";

export function report(id: Id, d: Draft, now: string, range: Range, all = G.bookings(d, now)): Report {
  const rows = all.filter((r) => within(r.at, span(range, now)));
  const priced = rows.map((r) => ({ r, ...parts(d, r) }));

  if (id === "orders") {
    const paid = priced.filter((x) => done(x.r));
    return {
      cols: [{ head: "Booking" }, { head: "Booked on", as: "time" }, { head: "Guest" }, { head: "Email", file: true }, { head: "Phone", file: true }, { head: "Bought" }, { head: "Paid by", file: true }, { head: "Status" }, { head: "Tickets, ₹", as: "money" }, { head: "Add-ons, ₹", as: "money", file: !d.setup.addons.length }, { head: "GST, ₹", as: "money", file: !d.options.tax.on }, { head: "Total, ₹", as: "money" }],
      rows: priced.map((x) => [x.r.code, x.r.at, x.r.name, x.r.email, x.r.phone, names([...x.r.lines, ...x.r.extras]), x.r.pay, G.STATUS[x.r.status], x.base, x.extras, x.gst, x.total]),
      foot: ["Paid bookings", "", "", "", "", "", "", "", add(paid.map((x) => x.base)), add(paid.map((x) => x.extras)), add(paid.map((x) => x.gst)), add(paid.map((x) => x.total))],
    };
  }
  if (id === "channels") {
    const groups = Object.values(Object.groupBy(priced, (x) => `${x.r.kind}/${x.r.pay}`)).map((g) => g!);
    const line = (g: typeof priced) => {
      const kept = g.filter((x) => done(x.r));
      const sum = (status: G.Row["status"]) => add(g.filter((x) => x.r.status === status).map((x) => x.total));
      return [kept.length, kept.reduce((n, x) => n + G.countOf(x.r), 0), add(kept.map((x) => x.total)), sum("unpaid"), sum("refunded")];
    };
    return {
      cols: [{ head: "Booked" }, { head: "Paid by" }, { head: "Bookings", as: "num" }, { head: "Tickets", as: "num" }, { head: "Sales, ₹", as: "money" }, { head: "Not paid yet, ₹", as: "money" }, { head: "Refunded, ₹", as: "money" }],
      rows: groups.map((g) => [CHANNEL[g[0].r.kind], g[0].r.pay, ...line(g)]).sort((a, b) => Number(b[4]) - Number(a[4])),
      foot: ["Total", "", ...line(priced)],
    };
  }
  if (id === "tickets") {
    const sold = rows.flatMap((r) => [...r.lines.map((l) => ({ id: l.ticket, r, count: l.count, ...split(d, r, l) })), ...r.extras.map((x) => ({ id: x.id, r, count: x.count, base: x.count * x.price, gst: 0, total: x.count * x.price }))]);
    const line = (list: typeof sold) => {
      const kept = list.filter((x) => done(x.r));
      const count = (status: G.Row["status"][]) => list.filter((x) => status.includes(x.r.status)).reduce((n, x) => n + x.count, 0);
      return [count(["paid", "free"]), count(["unpaid"]), count(["refunded", "cancelled", "late"]), add(kept.map((x) => x.base)), add(kept.map((x) => x.gst)), add(kept.map((x) => x.total))];
    };
    const kinds = [...d.setup.tickets.map((t) => ({ id: t.id, name: t.name, type: "Ticket" })), ...d.setup.addons.map((a) => ({ id: a.id, name: a.name, type: "Add-on" }))];
    return {
      cols: [{ head: "Name" }, { head: "Type" }, { head: "Sold", as: "num" }, { head: "Not paid yet", as: "num" }, { head: "Refunded or cancelled", as: "num" }, { head: "Price, ₹", as: "money", file: !d.options.tax.on }, { head: "GST, ₹", as: "money", file: !d.options.tax.on }, { head: "Total, ₹", as: "money" }],
      rows: kinds.map((k) => [k.name, k.type, ...line(sold.filter((x) => x.id === k.id))]),
      ...(kinds.length && { foot: ["Total", "", ...line(sold)] }),
    };
  }
  if (id === "places") {
    const left = G.leftOf(d, now);
    const dates = Math.max(1, datesOf(d).length); // each has its own places
    const taken = rows.filter(G.holds).flatMap((r) => r.lines);
    return {
      cols: [{ head: "Ticket" }, { head: "Section" }, { head: "In all", as: "num" }, { head: "On hold", as: "num" }, { head: "Booked", as: "num" }, { head: "Left", as: "num" }],
      rows: d.setup.tickets.map((t) => [t.name, d.setup.sections.find((x) => x.id === t.section)?.name ?? "", Number(t.quantity) * dates, T.heldOf(d.setup, t.id) * dates, taken.filter((l) => l.ticket === t.id).reduce((n, l) => n + l.count, 0), left[t.id]]),
    };
  }
  if (id === "addons") {
    const bought = rows.filter(done).flatMap((r) => r.extras.map((x) => ({ r, x })));
    return {
      cols: [{ head: "Guest" }, { head: "Email", file: true }, { head: "Phone", file: true }, { head: "Booking" }, { head: "Booked on", as: "time" }, { head: "Add-on" }, { head: "How many", as: "num" }, { head: "Paid, ₹", as: "money" }],
      rows: bought.map(({ r, x }) => [r.name, r.email, r.phone, r.code, r.at, x.name, x.count, x.count * x.price]),
      ...(bought.length && { foot: ["Total", "", "", "", "", "", bought.reduce((n, { x }) => n + x.count, 0), add(bought.map(({ x }) => x.count * x.price))] }),
    };
  }
  const people = G.door(d, now);
  const line = (list: G.Person[]) => { const all = list.reduce((n, p) => n + p.people, 0); const here = list.reduce((n, p) => n + p.arrived, 0); return [all, here, all - here]; };
  const groups = [...d.setup.tickets.map((t) => [t.name, "Ticket", ...line(people.filter((p) => p.ticket === t.id))]), ...d.guests.lists.map((l) => [l.name, "Guest list", ...line(people.filter((p) => p.list === l.id))])];
  return {
    cols: [{ head: "Ticket or list" }, { head: "Type" }, { head: "Expected", as: "num" }, { head: "Arrived", as: "num" }, { head: "Not here", as: "num" }],
    rows: people.length ? groups : [], ...(people.length && { foot: ["Total", "", ...line(people)] }),
  };
}
export const toFile = (r: Report): (string | number)[][] => [r.cols.map((c) => c.head.replace("₹", "INR")), ...r.rows.map((row) => row.map((v, i) => (r.cols[i].as === "time" && v ? T.showTime(String(v)) : v))), ...(r.foot ? [r.foot] : [])];

/* ---------- Analytics ---------- */

export type Measure = "people" | "tickets" | "bookings" | "sales";
export type By = "when" | "event" | "ticket" | "city" | "pay" | "weekday";
export type Group = { label: string; from?: string; to?: string } & Record<Measure, number>;
const WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY = 86_400_000;
const ms = (day: string) => Date.parse(`${day}T00:00:00Z`);
// City comes from the customer list, matched on phone because a booking's name and email can be corrected.
const CITY = new Map(CUSTOMERS.map((c) => [c.phone, c.city]));

type Unit = { r: G.Row & { event?: string }; label: string; people: number; tickets: number; sales: number };
const count = (list: Unit[]): Record<Measure, number> => ({
  people: list.reduce((n, u) => n + u.people, 0), tickets: list.reduce((n, u) => n + u.tickets, 0),
  bookings: new Set(list.map((u) => u.r.code)).size, sales: add(list.map((u) => u.sales)),
});
/** Refunded and cancelled bookings are left out, and unpaid ones add people but no sales. Sales are the same sums as the dashboard. */
export function analyse(all: (G.Row & { event?: string })[], now: string, range: Range, by: By, ticket: string): { groups: Group[]; total: Record<Measure, number>; before: Record<Measure, number> | null } {
  const units = all.filter(G.holds).flatMap((r): Unit[] => {
    const paid = (x: { count: number; price: number }) => (r.status === "paid" ? x.count * x.price : 0);
    return [
      ...r.lines.filter((l) => !ticket || l.ticket === ticket).map((l) => ({ r, label: l.name, people: l.count * l.admits, tickets: l.count, sales: paid(l) })),
      ...(ticket ? [] : r.extras.map((x) => ({ r, label: "Add-ons", people: 0, tickets: 0, sales: paid(x) }))),
    ];
  });
  const at = span(range, now);
  const inside = units.filter((u) => within(u.r.at, at));
  const today = now.slice(0, 10);
  const last = at.to && at.to < today ? at.to : today;
  const from = at.from || inside.reduce((min, u) => (u.r.at < min ? u.r.at : min), `${last}T`).slice(0, 10);
  const days = Math.max(1, Math.round((ms(last) - ms(from)) / DAY) + 1);
  const before = at.from ? count(units.filter((u) => within(u.r.at, { from: dayBefore(at.from, days), to: dayBefore(at.from, 1) }))) : null;

  if (by === "when") {
    const size = days <= 31 ? 1 : days <= 217 ? 7 : 28;
    const groups = Array.from({ length: Math.ceil(days / size) }, (_, i) => i).reverse().map((i): Group => {
      const start = dayBefore(last, (i + 1) * size - 1);
      const box = { from: start < from ? from : start, to: dayBefore(last, i * size) };
      return { label: "", ...box, ...count(inside.filter((u) => within(u.r.at, box))) };
    });
    return { groups, total: count(inside), before };
  }
  const labelOf = (u: Unit) => (by === "ticket" ? u.label : by === "event" ? u.r.event ?? "" : by === "pay" ? u.r.pay : by === "city" ? CITY.get(u.r.phone) ?? "Not known" : WEEK[(new Date(ms(u.r.at.slice(0, 10))).getUTCDay() + 6) % 7]);
  const found = Object.groupBy(inside, labelOf);
  const groups = Object.entries(found).map(([label, list]): Group => ({ label, ...count(list!) }));
  return { groups: by === "weekday" ? WEEK.map((w) => groups.find((g) => g.label === w) ?? { label: w, ...count([]) }) : groups, total: count(inside), before };
}
/** Up or down on the time before, in whole percent. Nothing to compare with gives null. */
export const change = (now: number, before: number): number | null => (before ? Math.round(((now - before) / before) * 100) : null);
