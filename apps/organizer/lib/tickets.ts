import { MAX_TICKETS } from "@tavaro/core/rules";

// The ticket set-up of a draft event. Numbers stay as typed (text) until they are sent.
// Times are India time, "YYYY-MM-DDTHH:mm", so they compare as text. An empty `from` means now; an empty `to` means when the event starts.
export type Kind = "paid" | "free" | "donation";
export type Ticket = {
  id: string; kind: Kind; name: string; quantity: string; price: string; admits: string; section: string; coverFee: boolean; gst: boolean;
  from: string; to: string; waitlist: boolean; alert: boolean;
  showEnd: boolean; description: string; hidden: boolean; min: string; max: string; channel: Channel; eticket: boolean; pickup: boolean; checkIn: string;
};
export type Channel = "Everywhere" | "Online only" | "At the door only";
export type Section = { id: string; name: string; capacity: string };
export type Addon = { id: string; name: string; quantity: string; price: string; description: string; needs: string; note: string; min: string; max: string; from: string; to: string; hidden: boolean };
export type Donation = { id: string; name: string; description: string; mode: "fixed" | "suggested"; amount: string; from: string; to: string };
export type PromoKind = "code" | "standard" | "quantity" | "bxgy";
export type Promo = {
  id: string; kind: PromoKind; name: string; unit: "percent" | "amount"; off: string; minTickets: string; get: string; pay: string;
  limit: string; reveal: boolean; all: boolean; to: string[]; from: string; until: string;
};
export type Hold = { id: string; name: string; ticket: string; count: string };
export type Setup = {
  tickets: Ticket[]; sections: Section[]; addons: Addon[]; donations: Donation[]; promos: Promo[]; holds: Hold[];
  capacity: string; capacityAlert: boolean;
  showLeft: boolean; button: "Book tickets" | "Reserve a spot"; endedNote: string; qr: "now" | "48" | "24";
};

export const EMPTY_SETUP: Setup = {
  tickets: [], sections: [], addons: [], donations: [], promos: [], holds: [], capacity: "", capacityAlert: true,
  showLeft: false, button: "Book tickets", endedNote: "", qr: "now",
};

const id = () => Math.random().toString(36).slice(2); // only unique within one draft; randomUUID needs HTTPS
export const newTicket = (kind: Kind): Ticket => ({
  id: id(), kind, name: "General Admission", quantity: "100", price: "", admits: "1", section: "", coverFee: false, gst: true, from: "", to: "", waitlist: false, alert: true,
  showEnd: true, description: "", hidden: false, min: "1", max: String(MAX_TICKETS), channel: "Everywhere", eticket: true, pickup: false, checkIn: "",
});
export const newSection = (): Section => ({ id: id(), name: "", capacity: "" });
export const newAddon = (): Addon => ({ id: id(), name: "", quantity: "", price: "", description: "", needs: "", note: "", min: "1", max: String(MAX_TICKETS), from: "", to: "", hidden: false });
export const newDonation = (): Donation => ({ id: id(), name: "Donation", description: "", mode: "fixed", amount: "", from: "", to: "" });
export const newPromo = (kind: PromoKind): Promo => ({
  id: id(), kind, name: "", unit: "percent", off: kind === "quantity" ? "20" : "", minTickets: "3", get: "4", pay: "3", limit: "", reveal: false, all: true, to: [], from: "", until: "",
});
export const newHold = (ticket = ""): Hold => ({ id: id(), name: "", ticket, count: "" });

const whole = (v: string, min: number, max: number) => /^\d+$/.test(v.trim()) && Number(v) >= min && Number(v) <= max;
const money = (v: string, min = 1) => /^\d{1,7}(\.\d{1,2})?$/.test(v.trim()) && Number(v) >= min;
const BIG = 100_000;
/** Why a number of tickets or places can't be used. */
const badCount = (v: string, what: string) => (/^\d+$/.test(v.trim()) && Number(v) > BIG ? `${what} can be at most ${BIG.toLocaleString("en-IN")}.` : `${what} must be a whole number, 1 or more.`);
/** Why an amount can't be used. `else` is for one that is missing, too low or not a number. */
const badMoney = (v: string, otherwise: string) => (/^\d+\.\d{3,}$/.test(v.trim()) ? "Use at most 2 digits after the point, for example 499.50." : /^\d{8,}(\.\d*)?$/.test(v.trim()) ? "The most is ₹99,99,999." : otherwise);
/** What to know about sales that end at a time already gone. */
export const overNote = (to: string, now: string) => (to && to <= now ? "This time has passed, so nobody can book it once you save." : "");

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;
export const priceLabel = (t: Ticket) => (t.kind === "free" ? "Free" : t.kind === "donation" ? (t.price.trim() ? `From ${rupees(Number(t.price))}` : "Any amount") : rupees(Number(t.price)));

/** Tickets of this type kept off sale. */
export const heldOf = (s: Setup, ticket: string, except = "") => s.holds.filter((h) => h.ticket === ticket && h.id !== except).reduce((n, h) => n + Number(h.count), 0);

/** People the tickets can let in. Ticket types in one section share its places. */
export function places(s: Setup): number {
  const people = (section: string) => s.tickets.filter((t) => t.section === section).reduce((n, t) => n + Number(t.quantity) * Number(t.admits), 0);
  return people("") + s.sections.reduce((n, x) => n + Math.min(Number(x.capacity), people(x.id)), 0);
}
/** The most people at the event: what the organizer set, or everything on sale. */
export const capacity = (s: Setup) => (s.capacity.trim() ? Number(s.capacity) : places(s));

/** What to fix, then the boxes it is about. The text is "" when it can be saved. */
export type Fix = [text: string, ...boxes: string[]];
const FINE: Fix = [""];
const checkTimes = (from: string, to: string, eventStart: string): Fix => {
  const end = to || eventStart;
  return from && end && from >= end ? (to ? ["Sales must end after they start.", "to"] : ["Sales must start before the event does.", "from"]) : FINE;
};
const checkOrder = (min: string, max: string, quantity: string): Fix | undefined => {
  const bad = Object.entries({ min, max }).filter(([, v]) => !whole(v, 1, MAX_TICKETS)).map(([box]) => box);
  if (bad.length) return [`Minimum and maximum per booking must be from 1 to ${MAX_TICKETS}.`, ...bad];
  if (Number(min) > Number(max)) return ["The minimum per booking can't be more than the maximum.", "min", "max"];
  if (Number(min) > Number(quantity)) return ["The minimum per booking is more than the quantity on sale.", "min"];
};

export function checkTicket(t: Ticket, s: Setup, eventStart: string): Fix {
  if (!t.name.trim()) return ["Give the ticket a name.", "name"];
  if (s.tickets.some((x) => x.id !== t.id && x.name.trim().toLowerCase() === t.name.trim().toLowerCase())) return ["Another ticket already has this name.", "name"];
  if (!whole(t.quantity, 1, BIG)) return [badCount(t.quantity, "Quantity"), "quantity"];
  if (t.kind === "paid" && !money(t.price)) return [badMoney(t.price, "Enter a price of at least ₹1, for example 800."), "price"];
  if (t.kind === "donation" && t.price.trim() && !money(t.price)) return [badMoney(t.price, "The lowest amount must be at least ₹1, or empty for any amount."), "price"];
  if (!whole(t.admits, 1, 20)) return ["People per ticket must be from 1 to 20.", "admits"];
  if (heldOf(s, t.id) > Number(t.quantity)) return [`${heldOf(s, t.id)} of these are on hold. Set a higher quantity or release a hold.`, "quantity"];
  if (!t.eticket && !t.pickup) return ["Choose at least one way for guests to get the ticket.", "eticket", "pickup"];
  if (t.checkIn.trim() && !whole(t.checkIn, 0, 1440)) return ["Check-in must open from 0 to 1440 minutes before the start.", "checkIn"];
  return checkOrder(t.min, t.max, t.quantity) ?? checkTimes(t.from, t.to, eventStart);
}
export function checkSection(x: Section, s: Setup): Fix {
  if (!x.name.trim()) return ["Give the section a name.", "name"];
  if (s.sections.some((y) => y.id !== x.id && y.name.trim().toLowerCase() === x.name.trim().toLowerCase())) return ["Another section already has this name.", "name"];
  return whole(x.capacity, 1, BIG) ? FINE : [badCount(x.capacity, "Places"), "capacity"];
}
export function checkAddon(a: Addon, eventStart: string): Fix {
  if (!a.name.trim()) return ["Give the add-on a name.", "name"];
  if (!whole(a.quantity, 1, BIG)) return [badCount(a.quantity, "Quantity"), "quantity"];
  if (a.price.trim() && !money(a.price, 0)) return [badMoney(a.price, "Enter the price in rupees, or leave it empty if it is free."), "price"];
  return checkOrder(a.min, a.max, a.quantity) ?? checkTimes(a.from, a.to, eventStart);
}
export function checkDonation(d: Donation, eventStart: string): Fix {
  if (!d.name.trim()) return ["Give the donation a name.", "name"];
  return !money(d.amount) ? [badMoney(d.amount, "Enter an amount of at least ₹1."), "amount"] : checkTimes(d.from, d.to, eventStart);
}
export function checkHold(h: Hold, s: Setup): Fix {
  if (!h.name.trim()) return ["Say who or what the hold is for.", "name"];
  const t = s.tickets.find((x) => x.id === h.ticket);
  if (!t) return ["Choose a ticket.", "ticket"];
  const free = Number(t.quantity) - heldOf(s, t.id, h.id);
  return whole(h.count, 1, BIG) && Number(h.count) <= free ? FINE : [`You can hold from 1 to ${free} of this ticket.`, "count"];
}
export function checkPromo(p: Promo, s: Setup, eventStart: string): Fix {
  const code = p.kind === "code";
  if (code && !/^[A-Za-z0-9_-]{3,30}$/.test(p.name.trim())) return ["A code is 3 to 30 letters or numbers, with no spaces.", "name"];
  if (!p.name.trim()) return ["Give the discount a name.", "name"];
  if (s.promos.some((x) => x.id !== p.id && (x.kind === "code") === code && x.name.trim().toLowerCase() === p.name.trim().toLowerCase())) return [code ? "This code is already in use." : "Another discount already has this name.", "name"];
  if (p.kind === "bxgy") {
    if (!whole(p.get, 2, MAX_TICKETS) || !whole(p.pay, 1, MAX_TICKETS) || Number(p.pay) >= Number(p.get)) return [`Guests must get more tickets than they pay for, up to ${MAX_TICKETS}.`, "get", "pay"];
  } else if (!(code && p.reveal && !p.off.trim())) { // a code may only unlock hidden tickets
    if (p.unit === "percent" ? !whole(p.off, 1, 100) : !money(p.off)) return [p.unit === "percent" ? "The discount must be from 1% to 100%." : badMoney(p.off, "The discount must be at least ₹1."), "off"];
  }
  if (p.kind === "quantity" && !whole(p.minTickets, 2, MAX_TICKETS)) return [`The discount can start at ticket 2 to ${MAX_TICKETS}.`, "minTickets"];
  if (!p.all && !p.to.length) return ["Choose at least one ticket for this discount.", "to"];
  if (p.limit.trim() && !whole(p.limit, 1, BIG)) return ["The ticket limit must be a whole number, or empty for no limit.", "limit"];
  const end = p.until || eventStart;
  return p.from && end && p.from >= end ? ["The discount must end after it starts.", p.until ? "until" : "from"] : FINE;
}

const off = (price: number, p: Promo) => Math.max(0, Math.round((p.unit === "percent" ? price * (1 - Number(p.off || 0) / 100) : price - Number(p.off || 0)) * 100) / 100);

/** What `count` tickets at `price` cost with this discount. */
export function totalWith(p: Promo, price: number, count: number): number {
  if (p.kind === "bxgy") return price * (count - Math.floor(count / Number(p.get)) * (Number(p.get) - Number(p.pay)));
  if (p.kind === "quantity") { // full price until the minimum is reached, then the discount on that ticket and every one after it
    const full = Math.min(count, Number(p.minTickets) - 1);
    return price * full + off(price, p) * (count - full);
  }
  return off(price, p) * count;
}

const nth = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
/** What a promotion gives in two short parts, for the end of its ticket. */
export function promoStub(p: Promo): [string, string] {
  if (p.kind === "bxgy") return [`${p.get} for ${p.pay}`, ""];
  if (p.kind === "code" && !p.off.trim()) return ["Unlocks", "hidden tickets"];
  return [p.unit === "percent" ? `${p.off || 0}%` : rupees(Number(p.off || 0)), p.kind === "quantity" ? `off from the ${nth(Number(p.minTickets))} ticket` : "off"];
}

const live = (from: string, to: string, now: string) => (from && from > now ? "later" : to && to <= now ? "ended" : "live");
export const saleState = (x: { from: string; to: string }, eventStart: string, now: string) => live(x.from, x.to || eventStart, now);
export const promoState = (p: Promo, eventStart: string, now: string) => live(p.from, p.until || eventStart, now);

/** One ticket's price on the event page, after any discount every guest gets. */
export function shownPrice(t: Ticket, s: Setup, eventStart: string, now: string): number {
  const price = Number(t.price);
  const offers = s.promos.filter((p) => p.kind === "standard" && (p.all || p.to.includes(t.id)) && promoState(p, eventStart, now) === "live");
  return Math.min(price, ...offers.map((p) => totalWith(p, price, 1)));
}

/** Takes a ticket out, with its holds. A discount for only that ticket is left with none, never widened to all. */
export const removeTicket = (s: Setup, ticket: string): Setup => ({
  ...s,
  tickets: s.tickets.filter((t) => t.id !== ticket),
  holds: s.holds.filter((h) => h.ticket !== ticket),
  promos: s.promos.map((p) => ({ ...p, to: p.to.filter((t) => t !== ticket) })),
  addons: s.addons.map((a) => (a.needs === ticket ? { ...a, needs: "" } : a)),
});
export const removeSection = (s: Setup, section: string): Setup => ({
  ...s, sections: s.sections.filter((x) => x.id !== section), tickets: s.tickets.map((t) => (t.section === section ? { ...t, section: "" } : t)),
});

/** Now in India, as the date fields write it. */
export const indiaAt = (ms: number) => new Date(ms + 5.5 * 3_600_000).toISOString().slice(0, 16);
export const indiaNow = () => indiaAt(Date.now());
export const hoursBefore = (at: string, hours: number) => new Date(Date.parse(`${at}:00Z`) - hours * 3_600_000).toISOString().slice(0, 16);
export const showTime = (at: string) => new Date(`${at}:00Z`).toLocaleString("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).replace(/\s([ap]m)$/i, (_, m: string) => ` ${m.toLowerCase()}`); // the server and the browser write AM and PM differently

/** One thing on the tickets step that can be added or changed. */
export type Item =
  | { is: "ticket"; x: Ticket }
  | { is: "section"; x: Section }
  | { is: "capacity"; x: { capacity: string; capacityAlert: boolean } }
  | { is: "addon"; x: Addon }
  | { is: "donation"; x: Donation }
  | { is: "promo"; x: Promo }
  | { is: "hold"; x: Hold };

/** What to fix before it can be kept, or nothing. */
export function checkItem(p: Item, s: Setup, start: string): Fix {
  switch (p.is) {
    case "ticket": return checkTicket(p.x, s, start);
    case "section": return checkSection(p.x, s);
    case "addon": return checkAddon(p.x, start);
    case "donation": return checkDonation(p.x, start);
    case "promo": return checkPromo(p.x, s, start);
    case "hold": return checkHold(p.x, s);
    case "capacity": return p.x.capacity.trim() && !/^[1-9]\d{0,5}$/.test(p.x.capacity.trim()) ? ["Capacity must be a whole number, or empty to match your tickets.", "capacity"] : FINE;
  }
}

const put = <X extends { id: string }>(list: X[], x: X) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? x : y)) : [...list, x]);

/** The tickets with this one added, or changed where it was. */
export function withItem(s: Setup, p: Item): Setup {
  switch (p.is) {
    case "ticket": return { ...s, tickets: put(s.tickets, p.x) };
    case "section": return { ...s, sections: put(s.sections, p.x) };
    case "addon": return { ...s, addons: put(s.addons, p.x) };
    case "donation": return { ...s, donations: put(s.donations, p.x) };
    case "promo": return { ...s, promos: put(s.promos, p.x) };
    case "hold": return { ...s, holds: put(s.holds, p.x) };
    case "capacity": return { ...s, ...p.x };
  }
}
