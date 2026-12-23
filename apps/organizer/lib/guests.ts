import type { ListChange } from "@tavaro/core/rules";
import type { Draft } from "../components/EventBuilder.tsx";
import { comingDates, datesOf, dayName, endAt, repeats, startAt } from "./dates.ts";
import { CASH_LIMIT, offlineBookings } from "./offline.ts";
import { okEmail } from "./options.ts";
import { startOf } from "./publish.ts";
import { orderTotal, sampleOrders, sums, type Order } from "./sales.ts";
import { WAYS } from "./tax.ts";
import * as T from "./tickets.ts";

// FRONT END ONLY: everyone coming to the event, however they got their place. Nothing is sent, charged or refunded until the backend is connected.
export type PayBy = "cash" | "upi" | "bank" | "cheque" | "card" | "free" | "other";
export const PAID_BY: Record<PayBy, string> = { cash: "Cash", upi: "UPI", bank: "Bank transfer", cheque: "Cheque or demand draft", card: "Card machine", free: "Free ticket", other: "Something else" };
export type Added = { code: string; at: string; name: string; email: string; phone: string; pay: PayBy; lines: Order["lines"]; on?: string };
export type Listed = { id: string; name: string; email: string; plus: number };
export type GuestList = { id: string; name: string; limit: string; guests: Listed[] };
export type Mail = { id: string; subject: string; body: string; who: "all" | "tickets" | "unpaid" | "lists"; to: string[]; when: "now" | "before" | "after" | "at"; days: string; at: string; made: string; sentAt: string; count: number };
export type Guests = { added: Added[]; lists: GuestList[]; mails: Mail[]; arrived: Record<string, { n: number; at: string }>; /** Corrected names and emails, by booking. */ edits: Record<string, { name: string; email: string }>; /** When tickets were last sent again, by booking. */ sent: Record<string, string> };

export const newId = () => Math.random().toString(36).slice(2);
export const newMail = (): Mail => ({ id: newId(), subject: "", body: "", who: "all", to: [], when: "before", days: "1", at: "", made: "", sentAt: "", count: 0 });
export const EMPTY_GUESTS: Guests = {
  added: [], lists: [], arrived: {}, edits: {}, sent: {},
  mails: [{ ...newMail(), id: "reminder", days: "2", subject: "Reminder: {event} is coming up", body: "Hi {name},\n\nWe look forward to seeing you at {event}.\n\nWhen: {date}\nWhere: {place}\n\nPlease keep your ticket ready at the entrance." }],
};

/* ---------- Every booking ---------- */

export type Kind = "online" | "offline" | "added";
export type Row = { code: string; kind: Kind; name: string; email: string; phone: string; at: string; lines: Order["lines"]; extras: Order["extras"]; total: number; status: "paid" | "free" | "unpaid" | "late" | "refunded" | "cancelled"; pay: string; /** The date they come, when the event repeats. */ on: string };
export const STATUS: Record<Row["status"], string> = { paid: "Paid", free: "Free", unpaid: "Unpaid", late: "Time ran out", refunded: "Refunded", cancelled: "Cancelled" };

/** Newest first. */
export function bookings(d: Draft, now: string): Row[] {
  const fix = <X extends { code: string; name: string; email: string }>(x: X): X => ({ ...x, ...d.guests.edits[x.code] });
  const over = (total: number): Row["status"] => (total ? "refunded" : "cancelled");
  const online = d.pub.sample ? sampleOrders(d, now, d.pub.refunded).map((o): Row => { const total = orderTotal(o); return { code: o.code, kind: "online", name: o.name, email: o.email, phone: o.phone, at: o.at, lines: o.lines, extras: o.extras, total, status: o.refunded ? over(total) : total ? "paid" : "free", pay: total ? "Paid online" : "Booked online", on: o.on }; }) : [];
  const offline = d.pub.sample ? offlineBookings(d, now).map((x): Row => ({ code: x.code, kind: "offline", name: x.name, email: x.email, phone: x.phone, at: x.at, lines: [{ ticket: x.ticket, name: x.ticketName, count: x.count, admits: x.people / x.count, price: x.total / x.count }], extras: [], total: x.total, status: x.status, pay: WAYS.find((w) => w.way === x.way)!.label, on: x.on })) : [];
  const added = d.guests.added.map((x): Row => { const total = x.lines.reduce((n, l) => n + l.count * l.price, 0); return { code: x.code, kind: "added", name: x.name, email: x.email, phone: x.phone, at: x.at, lines: x.lines, extras: [], total, status: d.pub.refunded.includes(x.code) ? "cancelled" : total ? "paid" : "free", pay: PAID_BY[x.pay], on: !repeats(d) ? "" : x.on && d.dates.includes(x.on) ? x.on : d.dates[0] ?? "" }; });
  return [...online, ...offline, ...added].map(fix).sort((a, b) => b.at.localeCompare(a.at));
}
export const countOf = (r: Row) => r.lines.reduce((n, l) => n + l.count, 0);
export const peopleOf = (r: Row) => r.lines.reduce((n, l) => n + l.count * l.admits, 0);
/** Whether it keeps its places: not refunded, not cancelled, and not out of time to pay. */
export const holds = (r: Row) => r.status === "paid" || r.status === "free" || r.status === "unpaid";
/** Refunds from here are for online bookings, and cancels for the ones added by hand. Offline ones have their own page. */
export const canUndo = (r: Row) => r.kind !== "offline" && holds(r);
export const ticketed = (r: Row) => r.status === "paid" || r.status === "free" || (r.status === "unpaid" && r.pay === WAYS[0].label);

/** Said before any online refund. */
export const REFUND_NOTE = "Razorpay sends it back the way they paid, usually in 5 to 7 working days, and keeps its fee.";
export const adds = (list: Row[], kind: Kind) => list.filter((r) => r.kind === kind).reduce((n, r) => n + r.total, 0);
/** What to ask before refunding or cancelling. `came` is how many of these entries have already arrived. */
export function undoText(list: Row[], came: number): string {
  const online = adds(list, "online");
  const byHand = adds(list, "added");
  const one = list.length === 1;
  return [`${online ? "Refund" : "Cancel"} ${one ? `${list[0].name}'s booking ${list[0].code}` : `${list.length} bookings`}${online ? ` and give back ${T.rupees(online)}` : ""}?\n`,
    came > 0 && `${one ? "This guest has" : "Some of these guests have"} already arrived.`, online > 0 && REFUND_NOTE, byHand > 0 && `${T.rupees(byHand)} was paid to you directly, so return that yourself.`, "This can't be undone. In this trial no money moves."].filter(Boolean).join(" ");
}
/** When it happened decides whether it comes off this payout or a later one. */
export const refund = <X extends { refunded: string[]; refundedAt: Record<string, string> }>(x: X, codes: string[], at: string): X => ({ ...x, refunded: [...new Set([...x.refunded, ...codes])], refundedAt: { ...Object.fromEntries(codes.map((c) => [c, at])), ...x.refundedAt } });
export const undone = (list: Row[]) => `${list.length === 1 ? `${list[0].code} is` : `${list.length} bookings are`} ${adds(list, "online") ? "refunded" : "cancelled"}.`;

export type Look = { q: string; type: "all" | Kind | "over"; days: string; sort: "new" | "old" | "name" | "most"; on?: string };
export function findRows<R extends Row>(rows: R[], f: Look, now: string): R[] {
  const look = f.q.trim().toLowerCase();
  const from = f.days ? T.hoursBefore(`${now.slice(0, 10)}T00:00`, (Number(f.days) - 1) * 24) : "";
  return rows.filter((r) => (!f.on || r.on === f.on) && (f.type === "all" || (f.type === "over" ? !holds(r) : r.kind === f.type)) && r.at >= from && [r.code, r.name, r.email, r.phone, ...r.lines.map((l) => l.name)].some((x) => x.toLowerCase().includes(look)))
    .sort((a, b) => (f.sort === "old" ? a.at.localeCompare(b.at) : f.sort === "name" ? a.name.localeCompare(b.name) : f.sort === "most" ? b.total - a.total : b.at.localeCompare(a.at)));
}

/** Everyone with a ticket, but only the money that came in online. `direct` is what guests paid the organizer themselves. */
export function totals(d: Draft, now: string) {
  const sum = sums(d.pub.sample ? sampleOrders(d, now, d.pub.refunded) : []);
  const rows = bookings(d, now).filter((r) => r.kind !== "online" && ticketed(r));
  const sold = { ...sum.sold };
  for (const l of rows.flatMap((r) => r.lines)) sold[l.ticket] = (sold[l.ticket] ?? 0) + l.count;
  const n = rows.reduce((c, r) => c + countOf(r), 0);
  const free = rows.filter((r) => r.status === "free").reduce((c, r) => c + countOf(r), 0);
  return { ...sum, sold, orders: sum.orders + rows.length, tickets: sum.tickets + n, free: sum.free + free, paid: sum.paid + n - free, people: sum.people + rows.reduce((c, r) => c + peopleOf(r), 0), direct: rows.filter((r) => r.status === "paid").reduce((c, r) => c + r.total, 0) };
}

/** How many of each ticket went on the date that sold the most, because each date has the full number. Everything sold, when there is only one date. */
export function busiest(d: Draft, now: string): Record<string, number> {
  if (!repeats(d)) return totals(d, now).sold;
  const rows = bookings(d, now).filter(ticketed);
  const on = (day: string, id: string) => rows.filter((r) => r.on === day).flatMap((r) => r.lines).filter((l) => l.ticket === id).reduce((n, l) => n + l.count, 0);
  return Object.fromEntries(d.setup.tickets.map((t) => [t.id, Math.max(0, ...d.dates.map((x) => on(x, t.id)))]));
}

/* ---------- Adding someone by hand ---------- */

/** How many of each ticket can still be given out. Guest lists don't count. An event that repeats: on one date, or over every date still to come. */
export function leftOf(d: Draft, now: string, on = ""): Record<string, number> {
  const s = d.setup;
  if (repeats(d) && !on) {
    const each = comingDates(d, now).map((x) => leftOf(d, now, x));
    return Object.fromEntries(s.tickets.map((t) => [t.id, each.reduce((n, x) => n + x[t.id], 0)]));
  }
  const lines = bookings(d, now).filter((r) => holds(r) && (!on || r.on === on)).flatMap((r) => r.lines);
  const people = (of: (ticket: string) => boolean) => lines.filter((l) => of(l.ticket)).reduce((n, l) => n + l.count * l.admits, 0);
  const free = T.capacity(s) - people(() => true);
  return Object.fromEntries(s.tickets.map((t) => {
    const section = s.sections.find((x) => x.id === t.section);
    const room = section ? Number(section.capacity) - people((id) => s.tickets.find((x) => x.id === id)?.section === section.id) : Infinity;
    const left = Number(t.quantity) - T.heldOf(s, t.id) - lines.filter((l) => l.ticket === t.id).reduce((n, l) => n + l.count, 0);
    return [t.id, Math.max(0, Math.min(left, Math.floor(Math.min(free, room) / (Number(t.admits) || 1))))];
  }));
}
export type AddForm = { on: string; name: string; email: string; phone: string; pay: PayBy; counts: Record<string, string>; prices: Record<string, string> };
export const EMPTY_ADD: AddForm = { on: "", name: "", email: "", phone: "", pay: "cash", counts: {}, prices: {} };
const priceOf = (f: AddForm, t: T.Ticket) => (f.pay === "free" || t.kind === "free" ? 0 : Number(f.prices[t.id] ?? t.price));
export const linesOf = (f: AddForm, d: Draft): Order["lines"] => d.setup.tickets.filter((t) => Number(f.counts[t.id]) > 0).map((t) => ({ ticket: t.id, name: t.name, count: Number(f.counts[t.id]), admits: Number(t.admits) || 1, price: priceOf(f, t) }));
export function checkAdd(f: AddForm, d: Draft, now: string): { on?: string; name?: string; email?: string; phone?: string; tickets?: string } {
  const lines = linesOf(f, d);
  const day = repeats(d) ? f.on : "";
  const left = leftOf(d, now, day);
  const typed = d.setup.tickets.find((t) => !/^\d{0,4}$/.test((f.counts[t.id] ?? "").trim()));
  const price = d.setup.tickets.find((t) => Number(f.counts[t.id]) > 0 && f.pay !== "free" && t.kind !== "free" && !/^\d{1,7}(\.\d{1,2})?$/.test((f.prices[t.id] ?? t.price).trim()));
  const over = lines.find((l) => l.count > left[l.ticket]);
  const people = lines.reduce((n, l) => n + l.count * l.admits, 0);
  const free = T.capacity(d.setup) - bookings(d, now).filter((r) => holds(r) && (!day || r.on === day)).reduce((n, r) => n + peopleOf(r), 0);
  const tickets = typed ? `Enter a whole number of tickets for ${typed.name}.` : !lines.length ? "Add at least one ticket." : price ? `Enter the price paid for ${price.name}, or choose Free ticket.`
    : over ? `${left[over.ticket] ? `Only ${left[over.ticket]} ${over.name} left` : `${over.name} is full`}. Add more tickets or section places, or release held tickets, first.` : people > free ? `Only ${Math.max(0, free)} places are left ${day ? `on ${dayName(day)}` : "at this event"}.`
    : f.pay === "cash" && lines.reduce((n, l) => n + l.count * l.price, 0) >= CASH_LIMIT ? "Income tax rules don't allow ₹2 lakh or more in cash from one guest for an event. Choose another way to pay." : "";
  return {
    ...(repeats(d) && !comingDates(d, now).includes(f.on) && { on: "Choose which date they are coming." }),
    ...(!f.name.trim() && { name: "Enter the guest's name." }),
    ...(f.email.trim() && !okEmail(f.email) && { email: "Enter a full email address, like name@example.com." }),
    ...(f.phone.trim() && !/^\+?[\d\s-]{8,16}$/.test(f.phone.trim()) && { phone: "Enter a full phone number." }),
    ...(tickets && { tickets }),
  };
}
/** Cancelled ones stay in the list, so a booking number is never used twice. */
export const toAdded = (f: AddForm, d: Draft, now: string): Added => ({ code: `TV-${7001 + d.guests.added.length}`, at: now, name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), pay: f.pay, lines: linesOf(f, d), ...(repeats(d) && { on: f.on }) });

/* ---------- Guest lists ---------- */

export const MAX_LISTS = 50;
export const MAX_PLUS = 20;
export const listPeople = (l: GuestList) => l.guests.reduce((n, g) => n + 1 + g.plus, 0);
const limitOk = (v: string) => !v.trim() || (/^\d{1,5}$/.test(v.trim()) && Number(v) > 0);
export const checkList = (name: string, limit: string, lists: GuestList[], id = ""): string =>
  !name.trim() ? "Name the list." : lists.some((l) => l.id !== id && l.name.toLowerCase() === name.trim().toLowerCase()) ? "You already have a list with that name."
    : !limitOk(limit) ? "Enter 1 or more, or leave it empty for no limit." : limit.trim() && Number(limit) < listPeople(lists.find((l) => l.id === id) ?? { id, name, limit, guests: [] }) ? "There are already more people than that on the list." : "";
/** Reads one guest per line: a name, then an email and how many people they bring, in any order. Says which lines it left out, and why. */
export function readGuests(text: string, l: GuestList): { guests: Listed[]; skipped: string[] } {
  const guests: Listed[] = [];
  const skipped: string[] = [];
  let room = l.limit.trim() ? Number(l.limit) - listPeople(l) : Infinity;
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const parts = line.split(/[,;\t]/).map((x) => x.trim()).filter(Boolean);
    const email = parts.find((x) => x.includes("@")) ?? "";
    const plus = parts.find((x) => /^\+?\d+$/.test(x)) ?? "0";
    const name = parts.find((x) => x !== email && x !== plus) ?? "";
    const n = Number(plus);
    const same = (g: Listed) => g.name.toLowerCase() === name.toLowerCase() && g.email.toLowerCase() === email.toLowerCase();
    const why = !name ? "no name" : name.length > 100 ? "the name is too long" : email && !okEmail(email) ? "the email isn't complete" : n > MAX_PLUS ? `more than ${MAX_PLUS} extra people` : [...l.guests, ...guests].some(same) ? "already on the list" : 1 + n > room ? "the list is full" : "";
    if (why) return skipped.push(`Line ${i + 1}: ${why}`);
    room -= 1 + n;
    guests.push({ id: newId(), name, email, plus: n });
  });
  return { guests, skipped };
}

/** One change to the lists kept in this browser. The booking system does the same for a real event. */
export function changeLists(lists: GuestList[], x: ListChange): GuestList[] {
  if (x.do === "delete") return lists.filter((l) => l.id !== x.id);
  if (x.do === "save") {
    const next = { name: x.name, limit: x.most === null ? "" : String(x.most) };
    return x.id ? lists.map((l) => (l.id === x.id ? { ...l, ...next } : l)) : [...lists, { id: newId(), ...next, guests: [] }];
  }
  return lists.map((l) => (l.id !== x.id ? l : { ...l, guests: x.do === "add" ? [...l.guests, ...x.guests.map((g) => ({ ...g, id: newId() }))] : l.guests.filter((g) => g.id !== x.guest) }));
}

/* ---------- The door ---------- */

export type Person = { key: string; code: string; name: string; email: string; phone: string; ticket: string; what: string; list: string; people: number; owes: number; at: string; arrived: number; arrivedAt: string };
/** Everyone to let in, one entry for each kind of ticket in a booking. With `on`, for that date only. Guest lists come to every date, and are ticked off on each. */
export function door(d: Draft, now: string, on = ""): Person[] {
  const lists = repeats(d) ? datesOf(d) : [];
  const seen = (id: string, people: number) => { // over every date: whether they came at all
    const all = lists.map((x) => came(`list/${id}@${x}`, people)).filter((x) => x.arrived);
    return all.sort((a, b) => b.arrived - a.arrived)[0] ?? { arrived: 0, arrivedAt: "" };
  };
  const came = (key: string, people: number) => ({ arrived: Math.min(people, d.guests.arrived[key]?.n ?? 0), arrivedAt: d.guests.arrived[key]?.at ?? "" });
  const booked = bookings(d, now).filter((r) => ticketed(r) && (!on || r.on === on)).flatMap((r) => r.lines.map((l): Person => {
    const key = `${r.code}/${l.ticket}`;
    const people = l.count * l.admits;
    return { key, code: r.code, name: r.name, email: r.email, phone: r.phone, ticket: l.ticket, what: `${l.count} ${l.name}`, list: "", people, owes: r.status === "unpaid" ? r.total : 0, at: r.at, ...came(key, people) };
  }));
  const listed = d.guests.lists.flatMap((l) => l.guests.map((g): Person => ({ key: `list/${g.id}${on && `@${on}`}`, code: "", name: g.name, email: g.email, phone: "", ticket: "", what: l.name, list: l.id, people: 1 + g.plus, owes: 0, at: "", ...(on || !lists.length ? came(`list/${g.id}${on && `@${on}`}`, 1 + g.plus) : seen(g.id, 1 + g.plus)) })));
  return [...booked, ...listed].sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
}
export const lastName = (name: string) => name.trim().split(/\s+/).at(-1) ?? "";
/** Lets in `n` more from each entry, never more than booked. */
export function letIn(arrived: Guests["arrived"], who: Person[], n: number, now: string): Guests["arrived"] {
  return { ...arrived, ...Object.fromEntries(who.filter((p) => p.arrived < p.people).map((p) => [p.key, { n: Math.min(p.people, p.arrived + n), at: now }])) };
}

/* ---------- Emails to guests ---------- */

export const hasPlace = (d: Draft) => (d.where === "online" ? d.link.trim() : d.where === "tba" ? "To be announced" : d.place.trim());
export const WORDS = ["name", "event", "date", "place"] as const;
export const fill = (text: string, d: Draft, name: string) => {
  const start = startOf(d);
  const words: Record<string, string> = { name: name.trim().split(/\s+/)[0] || "there", event: d.title.trim(), date: start ? T.showTime(start) : "To be announced", place: hasPlace(d) };
  return text.replace(/\{(\w+)\}/g, (all, w: string) => words[w] ?? all);
};
/** Before and after are counted from each date, so an event that repeats sends once for every one. This is the next time, or the last. */
export function sendAt(m: Mail, d: Draft, now = T.indiaNow()): string {
  if (m.sentAt || m.when === "at") return m.sentAt || m.at;
  if (m.when === "now") return "";
  const all = datesOf(d).map((x) => (m.when === "before" ? T.hoursBefore(startAt(d, x), Number(m.days) * 24) : T.hoursBefore(endAt(d, x), Number(m.days) * -24)));
  return all.find((x) => x > now) ?? all.at(-1) ?? "";
}
/** Missed: its time had already passed when it was saved, or when the event went live. */
export function mailState(m: Mail, d: Draft, now: string): "sent" | "scheduled" | "missed" {
  const at = sendAt(m, d, now);
  if (m.sentAt) return "sent";
  return !at || at <= (m.made > d.pub.liveAt ? m.made : d.pub.liveAt) ? "missed" : at <= now ? "sent" : "scheduled";
}
export const mailWhen = (m: Mail, d: Draft) => { const at = sendAt(m, d); return at ? `${T.showTime(at)}${!m.sentAt && m.when !== "at" && repeats(d) && d.dates.length > 1 ? ", and again for each date" : ""}` : "No date"; };
/** One email for each address, however many bookings it has. `without` counts people who left no email. */
export function recipients(m: Mail, d: Draft, now: string): { to: { name: string; email: string }[]; without: number } {
  const people = m.who === "unpaid" ? bookings(d, now).filter((r) => r.status === "unpaid") : door(d, now).filter((p) => m.who === "all" || (m.who === "lists" ? !!p.list : m.to.includes(p.ticket)));
  const seen = new Map<string, { name: string; email: string }>();
  for (const { name, email } of people) if (email && !seen.has(email.toLowerCase())) seen.set(email.toLowerCase(), { name, email });
  return { to: [...seen.values()], without: people.filter((p) => !p.email).length };
}
export function checkMail(m: Mail, d: Draft, now: string): { subject?: string; body?: string; to?: string; when?: string } {
  const at = sendAt({ ...m, sentAt: "" }, d, now);
  const when = m.when === "now" ? "" : m.when !== "at" && !(/^\d{1,3}$/.test(m.days.trim()) && Number(m.days) <= 365) ? "Enter 0 to 365 days." : !at ? "Choose a date and time." : at <= now ? "That time has already passed. Choose a later one." : "";
  return {
    ...(!m.subject.trim() && { subject: "Write a subject." }), ...(!m.body.trim() && { body: "Write a message." }),
    ...(m.who === "tickets" && !m.to.length ? { to: "Choose at least one ticket." } : m.when === "now" && !recipients(m, d, now).to.length && { to: "Nobody in this group has an email address yet." }), ...(when && { when }),
  };
}
