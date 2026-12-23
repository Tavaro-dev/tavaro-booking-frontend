import type { Draft } from "../components/EventBuilder.tsx";

export type Order = { code: string; name: string; email: string; phone: string; at: string; lines: { ticket: string; name: string; count: number; admits: number; price: number }[]; extras: Extra[]; refunded: boolean; /** The date they booked, when the event repeats. */ on: string };
export type Extra = { id: string; name: string; count: number; price: number };

const DAY = 86_400_000;
export const dayBefore = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) - n * DAY).toISOString().slice(0, 10);

/** No generated bookings. Real sales come from the booking system. */
export function sampleOrders(_d: Draft, _now: string, _refunded: string[] = []): Order[] {
  return [];
}

export const orderTotal = (o: Order) => [...o.lines, ...o.extras].reduce((n, l) => n + l.count * l.price, 0);
export const orderTickets = (o: Order) => o.lines.reduce((n, l) => n + l.count, 0);

/** Refunded bookings never count as sales, and their tickets are free again. */
export function sums(orders: Order[]) {
  const kept = orders.filter((o) => !o.refunded);
  const lines = kept.flatMap((o) => o.lines);
  const sold: Record<string, number> = {};
  for (const l of lines) sold[l.ticket] = (sold[l.ticket] ?? 0) + l.count;
  const free = lines.filter((l) => !l.price).reduce((n, l) => n + l.count, 0);
  const tickets = lines.reduce((n, l) => n + l.count, 0);
  return {
    orders: kept.length, sales: kept.reduce((n, o) => n + orderTotal(o), 0), refunds: orders.filter((o) => o.refunded).reduce((n, o) => n + orderTotal(o), 0),
    tickets, free, paid: tickets - free, people: lines.reduce((n, l) => n + l.count * l.admits, 0), sold,
  };
}

export type Bar = { from: string; to: string; sales: number; tickets: number };
/** Sales up to today: a bar a day, or a bar a week for longer ranges. */
export function trend(orders: Order[], now: string, days: number): Bar[] {
  const size = days > 31 ? 7 : 1;
  const count = Math.ceil(days / size);
  const today = now.slice(0, 10);
  const bars: Bar[] = Array.from({ length: count }, (_, i) => ({ from: dayBefore(today, (count - i) * size - 1), to: dayBefore(today, (count - 1 - i) * size), sales: 0, tickets: 0 }));
  for (const o of orders) {
    const day = o.at.slice(0, 10);
    const bar = !o.refunded && bars.find((b) => day >= b.from && day <= b.to);
    if (bar) { bar.sales += orderTotal(o); bar.tickets += orderTickets(o); }
  }
  return bars;
}

/** Round axis steps covering `max`: 0, a step, and so on. Whole numbers only. */
export function ticks(max: number): number[] {
  const raw = Math.max(max, 4) / 4;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * unit).find((x) => x >= raw && Number.isInteger(x)) ?? Math.ceil(raw));
  return Array.from({ length: Math.ceil(Math.max(max, 1) / step) + 1 }, (_, i) => i * step);
}

/** The end of the event's web address, from its title or what was typed. */
export const slug = (text: string) => text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
