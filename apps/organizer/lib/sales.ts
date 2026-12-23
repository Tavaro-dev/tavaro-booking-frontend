import { TicketRulesSchema } from "@tavaro/core/offer";
import { maxCount } from "@tavaro/core/rules";
import type { Draft } from "../components/EventBuilder.tsx";
import { CUSTOMERS } from "./dummy.ts";
import { datesOf, lastStart, repeats } from "./dates.ts";
import * as T from "./tickets.ts";

// DUMMY DATA: made-up bookings for this event's own tickets, so the dashboard has something to add up. Swap `sampleOrders` for the API later; the sums stay.
export type Order = { code: string; name: string; email: string; phone: string; at: string; lines: { ticket: string; name: string; count: number; admits: number; price: number }[]; extras: Extra[]; refunded: boolean; /** The date they booked, when the event repeats. */ on: string };
export type Extra = { id: string; name: string; count: number; price: number };

const DAY = 86_400_000;
const ANY = TicketRulesSchema.parse({}); // limits per booking and sections are worked out below
export const dayBefore = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) - n * DAY).toISOString().slice(0, 10);

/** The same event always gives the same bookings. They follow the rules real ones do: limits per booking, holds, sections and capacity. */
export function sampleOrders(d: Draft, now: string, refunded: string[] = []): Order[] {
  let seed = 7;
  const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const s = d.setup;
  const start = lastStart(d);
  const dates = repeats(d) ? datesOf(d) : []; // one date's worth of bookings, spread over them all
  const tickets = s.tickets.filter((t) => !t.hidden);
  if (!tickets.length) return [];
  const types = tickets.map((t) => ({ id: t.id, name: t.name, description: "", price: 0, admits: Number(t.admits), quantity: Number(t.quantity) - T.heldOf(s, t.id), rules: ANY }));
  const slot = { id: "", startsAt: "", left: Math.floor(T.capacity(s) * 0.7), sold: {} as Record<string, number>, extras: {} }; // about two thirds sold
  const inSection: Record<string, number> = {};
  const out: Order[] = [];
  for (let i = 0; i < 90; i++) {
    const n = rand(tickets.length);
    const t = tickets[n];
    const section = s.sections.find((x) => x.id === t.section);
    const room = section ? Math.floor((Number(section.capacity) - (inSection[section.id] ?? 0)) / types[n].admits) : Infinity;
    const most = Math.min(maxCount(types[n], types, slot, {}), room, Number(t.max));
    const count = Math.max(Number(t.min), Math.min(most, 1 + rand(4)));
    const who = CUSTOMERS[rand(CUSTOMERS.length)];
    const ago = Math.floor((rand(1000) / 1000) ** 1.6 * 88); // busier lately
    const time = `T${String(9 + rand(13)).padStart(2, "0")}:${String(rand(60)).padStart(2, "0")}`;
    if (count > most) continue;
    slot.left -= count * types[n].admits;
    slot.sold[t.id] = (slot.sold[t.id] ?? 0) + count;
    if (section) inSection[section.id] = (inSection[section.id] ?? 0) + count * types[n].admits;
    const today = now.slice(0, 10);
    const at = `${dayBefore(today, ago)}${time}`;
    const price = t.kind === "paid" ? T.shownPrice(t, s, start, now) : t.kind === "free" ? 0 : Math.max(Number(t.price) || 0, 100 * (1 + rand(8)));
    const code = `TV-${String(4100 + i * 7)}`;
    out.push({ code, name: who.name, email: who.email, phone: who.phone, at: at <= now ? at : `${dayBefore(today, 1)}${time}`, lines: [{ ticket: t.id, name: t.name, count, admits: types[n].admits, price }], extras: [], refunded: refunded.includes(code), on: dates[i % dates.length] ?? "" });
  }
  // Add-ons go on last, so adding one never changes who booked what.
  const left = Object.fromEntries(s.addons.map((a) => [a.id, Number(a.quantity) || 0]));
  for (const [i, o] of out.entries()) {
    o.extras = s.addons.flatMap((a, j) => {
      const count = Math.max(Number(a.min) || 1, 1 + (i % 2));
      const fits = !a.hidden && (!a.needs || o.lines.some((l) => l.ticket === a.needs)) && (!a.from || o.at >= a.from) && (!a.to || o.at <= a.to);
      if (!fits || (i + j) % 3 || count > (Number(a.max) || Infinity) || count > left[a.id]) return [];
      left[a.id] -= count;
      return [{ id: a.id, name: a.name, count, price: Number(a.price) || 0 }];
    });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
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
