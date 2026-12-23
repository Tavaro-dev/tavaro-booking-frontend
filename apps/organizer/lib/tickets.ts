import { MAX_TICKETS } from "@tavaro/core/rules";

// FRONT END ONLY: the ticket set-up of a draft event. Numbers stay as typed (text) until the backend is connected.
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

// Each check returns what to fix, or "" when it can be saved.
const checkTimes = (from: string, to: string, eventStart: string) => {
  const end = to || eventStart;
  return from && end && from >= end ? (to ? "Sales must end after they start." : "Sales must start before the event does.") : "";
};
const checkOrder = (min: string, max: string, quantity: string) => {
  if (!whole(min, 1, MAX_TICKETS) || !whole(max, 1, MAX_TICKETS)) return `Minimum and maximum per booking must be from 1 to ${MAX_TICKETS}.`;
  if (Number(min) > Number(max)) return "The minimum per booking can't be more than the maximum.";
  return Number(min) > Number(quantity) ? "The minimum per booking is more than the quantity on sale." : "";
};

export function checkTicket(t: Ticket, s: Setup, eventStart: string): string {
  if (!t.name.trim()) return "Give the ticket a name.";
  if (s.tickets.some((x) => x.id !== t.id && x.name.trim().toLowerCase() === t.name.trim().toLowerCase())) return "Another ticket already has this name.";
  if (!whole(t.quantity, 1, BIG)) return "Quantity must be a whole number, 1 or more.";
  if (t.kind === "paid" && !money(t.price)) return "Enter a price of at least ₹1, for example 800.";
  if (t.kind === "donation" && t.price.trim() && !money(t.price)) return "The lowest amount must be at least ₹1, or empty for any amount.";
  if (!whole(t.admits, 1, 20)) return "People per ticket must be from 1 to 20.";
  if (heldOf(s, t.id) > Number(t.quantity)) return `${heldOf(s, t.id)} of these are on hold. Set a higher quantity or release a hold.`;
  if (!t.eticket && !t.pickup) return "Choose at least one way for guests to get the ticket.";
  if (t.checkIn.trim() && !whole(t.checkIn, 0, 1440)) return "Check-in must open from 0 to 1440 minutes before the start.";
  return checkOrder(t.min, t.max, t.quantity) || checkTimes(t.from, t.to, eventStart);
}
export function checkSection(x: Section, s: Setup): string {
  if (!x.name.trim()) return "Give the section a name.";
  if (s.sections.some((y) => y.id !== x.id && y.name.trim().toLowerCase() === x.name.trim().toLowerCase())) return "Another section already has this name.";
  return whole(x.capacity, 1, BIG) ? "" : "Places must be a whole number, 1 or more.";
}
export function checkAddon(a: Addon, eventStart: string): string {
  if (!a.name.trim()) return "Give the add-on a name.";
  if (!whole(a.quantity, 1, BIG)) return "Quantity must be a whole number, 1 or more.";
  if (a.price.trim() && !money(a.price, 0)) return "Enter the price in rupees, or leave it empty if it is free.";
  return checkOrder(a.min, a.max, a.quantity) || checkTimes(a.from, a.to, eventStart);
}
export function checkDonation(d: Donation, eventStart: string): string {
  if (!d.name.trim()) return "Give the donation a name.";
  return !money(d.amount) ? "Enter an amount of at least ₹1." : checkTimes(d.from, d.to, eventStart);
}
export function checkHold(h: Hold, s: Setup): string {
  if (!h.name.trim()) return "Say who or what the hold is for.";
  const t = s.tickets.find((x) => x.id === h.ticket);
  if (!t) return "Choose a ticket.";
  const free = Number(t.quantity) - heldOf(s, t.id, h.id);
  return whole(h.count, 1, BIG) && Number(h.count) <= free ? "" : `You can hold from 1 to ${free} of this ticket.`;
}
export function checkPromo(p: Promo, s: Setup, eventStart: string): string {
  const code = p.kind === "code";
  if (code && !/^[A-Za-z0-9_-]{3,30}$/.test(p.name.trim())) return "A code is 3 to 30 letters or numbers, with no spaces.";
  if (!p.name.trim()) return "Give the discount a name.";
  if (s.promos.some((x) => x.id !== p.id && (x.kind === "code") === code && x.name.trim().toLowerCase() === p.name.trim().toLowerCase())) return code ? "This code is already in use." : "Another discount already has this name.";
  if (p.kind === "bxgy") {
    if (!whole(p.get, 2, MAX_TICKETS) || !whole(p.pay, 1, MAX_TICKETS) || Number(p.pay) >= Number(p.get)) return `Guests must get more tickets than they pay for, up to ${MAX_TICKETS}.`;
  } else if (!(code && p.reveal && !p.off.trim())) { // a code may only unlock hidden tickets
    if (p.unit === "percent" ? !whole(p.off, 1, 100) : !money(p.off)) return p.unit === "percent" ? "The discount must be from 1% to 100%." : "The discount must be at least ₹1.";
  }
  if (p.kind === "quantity" && !whole(p.minTickets, 2, MAX_TICKETS)) return `Minimum tickets must be from 2 to ${MAX_TICKETS}.`;
  if (!p.all && !p.to.length) return "Choose at least one ticket for this discount.";
  if (p.limit.trim() && !whole(p.limit, 1, BIG)) return "The ticket limit must be a whole number, or empty for no limit.";
  const end = p.until || eventStart;
  return p.from && end && p.from >= end ? "The discount must end after it starts." : "";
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
export function promoLabel(p: Promo): string {
  const value = p.unit === "percent" ? `${p.off || 0}% off` : `${rupees(Number(p.off || 0))} off`;
  if (p.kind === "bxgy") return `Get ${p.get} for the price of ${p.pay}`;
  if (p.kind === "quantity") return `${value} the ${nth(Number(p.minTickets))} ticket and each one after`;
  return p.kind === "code" && !p.off.trim() ? "Unlocks hidden tickets" : value;
}

/** The same offer in two short parts, for the end of its ticket. */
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
