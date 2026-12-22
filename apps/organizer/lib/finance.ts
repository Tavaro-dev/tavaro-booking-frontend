import type { Draft } from "../components/EventBuilder.tsx";
import { EMPTY } from "./draft.ts";
import { STATUS as BOOKING } from "./guests.ts";
import { allBookings, EMPTY_PAST, eventKey, eventsIn, type Entry, type Past } from "./orders.ts";
import { parts, span, split, type Range } from "./reports.ts";
import { showTime } from "./tickets.ts";

// FRONT END ONLY: works out what Razorpay should pay out, the way it normally does. Its own settlement reports replace this once it is connected.
// Tavaro is the only seller, so everything goes to the one bank account set in Tavaro's Razorpay account.
export type Status = "way" | "paid";
export const STATUS: Record<Status, string> = { way: "On its way", paid: "Paid" };
/** `from` is the payouts a refund came off, and `left` is what none of them could cover yet. */
export type Refund = { code: string; name: string; event: string; at: string; amount: number; from: { date: string; amount: number }[]; left: number };
/** Everything guests paid that reaches the bank on one day, whichever event it was for. */
export type Payout = { date: string; status: Status; tickets: number; addons: number; gst: number; fees: number; refunds: { code: string; event: string; amount: number }[]; amount: number; rows: Entry[] };

/** Razorpay's usual rate for UPI, Indian cards and net banking, then the GST on it. The account's real rate can differ. */
export const FEE = 0.02;
export const FEE_GST = 0.18;
const DAYS = 2;
const paise = (n: number) => Math.round(n * 100) / 100;
const add = (list: number[]) => paise(list.reduce((n, x) => n + x, 0));
export const feeOn = (amount: number) => paise(amount * FEE * (1 + FEE_GST));

/** Two working days after the payment. ponytail: bank holidays are not known here, Razorpay will. */
export function payDay(at: string): string {
  const day = new Date(`${at.slice(0, 10)}T00:00:00Z`);
  for (let n = 0; n < DAYS;) { day.setUTCDate(day.getUTCDate() + 1); if (day.getUTCDay() % 6) n++; }
  return day.toISOString().slice(0, 10);
}
/** The fee that comes out of our money. When guests pay it, it is added at checkout and never reaches us. */
function feeOf(d: Draft, r: Entry): number {
  const ours = r.lines.filter((l) => !r.mine || d.setup.tickets.find((t) => t.id === l.ticket)?.coverFee);
  return feeOn(add([...ours.map((l) => split(d, r, l).total), ...(ours.length === r.lines.length ? r.extras.map((x) => x.count * x.price) : [])]));
}
/** Only money taken online: guests who paid directly are not in here. */
const online = (d: Draft | null, past: Past, now: string) => allBookings(d, past, now).filter((r) => r.kind === "online" && r.total > 0).map((r) => ({ r, fee: feeOf(d ?? EMPTY, r), ...parts(d ?? EMPTY, r) }));

export function finance(d: Draft | null, past: Past, now: string) {
  const today = now.slice(0, 10);
  const priced = online(d, past, now);
  const payouts = Object.entries(Object.groupBy(priced, (x) => payDay(x.r.at))).map(([date, g]): Payout => {
    const list = g!;
    const sums = { tickets: add(list.map((x) => x.base)), addons: add(list.map((x) => x.extras)), gst: add(list.map((x) => x.gst)), fees: add(list.map((x) => x.fee)) };
    return { date, status: today < date ? "way" : "paid", ...sums, refunds: [], amount: paise(sums.tickets + sums.addons + sums.gst - sums.fees), rows: list.map((x) => x.r) };
  }).sort((a, b) => a.date.localeCompare(b.date));

  // A refund comes off the payouts after it, whichever event they are for. Older sample refunds have no time of their own.
  const refunds = priced.filter((x) => x.r.status === "refunded").map(({ r, total }): Refund => ({ code: r.code, name: r.name, event: r.event, at: (r.mine ? d!.pub : past).refundedAt[r.code] ?? r.at, amount: total, from: [], left: total }))
    .sort((a, b) => a.at.localeCompare(b.at));
  for (const c of refunds) for (const p of payouts) {
    const take = Math.min(c.left, p.amount);
    if (take <= 0 || p.date <= c.at.slice(0, 10)) continue;
    p.refunds.push({ code: c.code, event: c.event, amount: take });
    p.amount = paise(p.amount - take);
    c.from.push({ date: p.date, amount: take });
    c.left = paise(c.left - take);
  }
  const sum = (status: Status) => add(payouts.filter((p) => p.status === status).map((p) => p.amount));
  return { payouts, taken: add(priced.map((x) => x.total)), waiting: add(refunds.map((x) => x.left)), refunds: refunds.reverse(), events: eventsIn(priced.map((x) => x.r)), paid: sum("paid"), coming: sum("way"), fees: add(priced.map((x) => x.fee)), refunded: add(refunds.map((x) => x.amount)) };
}

/** One event's online money. A refunded booking still costs its fee. */
export function eventMoney(d: Draft, now: string) {
  const list = online(d, EMPTY_PAST, now).filter((x) => x.r.mine);
  const kept = list.filter((x) => x.r.status !== "refunded");
  const taken = add(list.map((x) => x.total));
  const refunded = paise(taken - add(kept.map((x) => x.total)));
  const fees = add(list.map((x) => x.fee));
  return { taken, refunded, fees, kept: paise(taken - refunded - fees), coming: add(kept.filter((x) => now.slice(0, 10) < payDay(x.r.at)).map((x) => x.total - x.fee)) };
}

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const UNITS: [number, string][] = [[10_000_000, "crore"], [100_000, "lakh"], [1000, "thousand"], [100, "hundred"]];
const words = (n: number): string => {
  const unit = UNITS.find(([x]) => n >= x);
  if (unit) return [words(Math.floor(n / unit[0])), unit[1], words(n % unit[0])].filter(Boolean).join(" ");
  return n < 20 ? ONES[n] : [TENS[Math.floor(n / 10)], ONES[n % 10]].filter(Boolean).join("-");
};
/** An amount the way it is written on a cheque. */
export function inWords(amount: number): string {
  const all = Math.round(amount * 100);
  const [rupees, rest] = [Math.floor(all / 100), all % 100];
  return `Rupees ${words(rupees) || "zero"}${rest ? ` and ${words(rest)} paise` : ""} only`;
}

export type Find = { event: string; status: "" | Status; range: Range; sort: "new" | "old" | "most" };
export function findPayouts(list: Payout[], f: Find, now: string): Payout[] {
  const { from, to } = span(f.range, now);
  const last = f.range.days && f.range.days !== "custom" ? now.slice(0, 10) : to; // "last 30 days" stops today, even though payouts reach ahead
  return list.filter((p) => (!f.event || p.rows.some((r) => eventKey(r) === f.event)) && (!f.status || p.status === f.status) && (!from || p.date >= from) && (!last || p.date <= last))
    .sort((a, b) => (f.sort === "most" ? b.amount - a.amount : f.sort === "old" ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)));
}
export const eventsOf = (p: Payout) => eventsIn(p.rows).map(([, title]) => title).join(", ");
/** Every line that makes up a payout, top to bottom. They add up to the amount. */
export const breakdown = (p: Payout): [string, number][] => [
  ["Ticket sales", p.tickets], ...(p.addons ? [["Add-ons", p.addons] as [string, number]] : []), ...(p.gst ? [["GST collected", p.gst] as [string, number]] : []),
  ...(p.fees ? [["Razorpay fees, with GST", -p.fees] as [string, number]] : []), ...p.refunds.map((c): [string, number] => [`Refund ${c.code}, ${c.event}`, -c.amount]),
];
export const statementFile = (p: Payout, d: Draft | null): (string | number)[][] => [
  ["Booking", "Booked on", "Event", "Guest", "Tickets (INR)", "Add-ons (INR)", "GST (INR)", "Total (INR)", "Razorpay fee (INR)", "Status"],
  ...p.rows.map((r) => { const x = parts(d ?? EMPTY, r); return [r.code, showTime(r.at), r.event, r.name, x.base, x.extras, x.gst, x.total, feeOf(d ?? EMPTY, r), BOOKING[r.status]]; }),
  [], ...breakdown(p), ["Payout", p.amount],
];
