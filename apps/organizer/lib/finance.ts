import { FEE } from "@tavaro/core/offer";
import type { Draft } from "./draft.ts";
import { bookings, type Row } from "./guests.ts";
import { stateOf } from "./publish.ts";
import { parts, split } from "./reports.ts";

const DAYS = 2;
const paise = (n: number) => Math.round(n * 100) / 100;
const add = (list: number[]) => paise(list.reduce((n, x) => n + x, 0));
/** Razorpay's rate as the booking system charges it, then the GST on it. The account's real rate can differ. */
export const feeOn = (amount: number, rate = FEE) => paise((amount * rate.percent * (100 + rate.gst)) / 10_000);

/** Two working days after the payment. ponytail: bank holidays are not known here, Razorpay will. */
export function payDay(at: string): string {
  const day = new Date(`${at.slice(0, 10)}T00:00:00Z`);
  for (let n = 0; n < DAYS;) { day.setUTCDate(day.getUTCDate() + 1); if (day.getUTCDay() % 6) n++; }
  return day.toISOString().slice(0, 10);
}
/** The fee that comes out of our money. When guests pay it, it is added at checkout and never reaches us. */
function feeOf(d: Draft, r: Row, rate = FEE): number {
  const ours = r.lines.filter((l) => d.setup.tickets.find((t) => t.id === l.ticket)?.coverFee);
  return feeOn(add([...ours.map((l) => split(d, r, l).total), ...(ours.length === r.lines.length ? r.extras.map((x) => x.count * x.price) : [])]), rate);
}
/** One event's online money. A refunded booking still costs its fee. */
export function eventMoney(d: Draft, now: string, rate = FEE) {
  const list = (stateOf(d.pub, now) === "draft" ? [] : bookings(d, now)).filter((r) => r.kind === "online" && r.total > 0).map((r) => ({ r, fee: feeOf(d, r, rate), ...parts(d, r) }));
  const kept = list.filter((x) => x.r.status !== "refunded");
  const taken = add(list.map((x) => x.total));
  const refunded = paise(taken - add(kept.map((x) => x.total)));
  const fees = add(list.map((x) => x.fee));
  return { taken, refunded, fees, kept: paise(taken - refunded - fees), coming: add(kept.filter((x) => now.slice(0, 10) < payDay(x.r.at)).map((x) => x.total - x.fee)) };
}
