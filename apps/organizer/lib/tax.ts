import type { Draft } from "./draft.ts";
import type { Order } from "./sales.ts";
import type { Ticket } from "./tickets.ts";

// GST and offline payments as the organizer sets them. The booking system works out what guests pay (packages/core/tests/price-cases.json holds both to the same sums).
export type Tax = { on: boolean; gstin: string; name: string; rate: string; mode: "add" | "include"; exempt: boolean; all: boolean; to: string[] };
export const EMPTY_TAX: Tax = { on: false, gstin: "", name: "", rate: "18", mode: "add", exempt: false, all: true, to: [] };

/** Shows with admission up to this much for each person carry no GST (notification 12/2017, entry 81). */
export const EXEMPT_UPTO = 500;

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const tidyGstin = (v: string) => v.replace(/\s/g, "").toUpperCase();
/** State code, PAN, a number, Z, then a check character that catches typing mistakes. */
export function okGstin(v: string): boolean {
  const g = tidyGstin(v);
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
  const sum = [...g.slice(0, 14)].reduce((n, c, i) => { const x = CHARS.indexOf(c) * (i % 2 ? 2 : 1); return n + Math.floor(x / 36) + (x % 36); }, 0);
  return CHARS[(36 - (sum % 36)) % 36] === g[14];
}

/** Whether two events charge GST the same way. Without it nothing else matters. */
export const sameTax = (a: Tax, b: Tax) => a.on === b.on && (!a.on || (["rate", "mode", "exempt"] as const).every((k) => a[k] === b[k]) && tidyGstin(a.gstin) === tidyGstin(b.gstin));

export function taxProblems(x: Tax): { gstin?: string; name?: string; rate?: string; to?: string } {
  if (!x.on) return {};
  return {
    ...(!okGstin(x.gstin) && { gstin: tidyGstin(x.gstin).length === 15 ? "This GSTIN isn't right. Check each character against your GST certificate." : "Enter your 15-character GSTIN." }),
    ...(!x.name.trim() && { name: "Enter the business name on your GST certificate." }),
    ...(!(/^\d{1,2}(\.\d{1,2})?$/.test(x.rate.trim()) && Number(x.rate) > 0 && Number(x.rate) <= 40) && { rate: "Enter a rate above 0 and up to 40." }),
  };
}

const paise = (n: number) => Math.round(n * 100) / 100;
export type Sum = { base: number; gst: number; total: number; why: "" | "off" | "free" | "small" | "unset" };
/** What one ticket at this price comes to. The ₹500 limit is for each person, so a couple pass is split in two first. */
export function withTax(x: Tax, t: Ticket, price: number): Sum {
  const none = (why: Sum["why"]): Sum => ({ base: price, gst: 0, total: price, why });
  const charged = t.gst !== false && (typeof t.gst === "boolean" ? t.gst : x.all || x.to.includes(t.id));
  if (!x.on || !charged) return none("off");
  if (taxProblems(x).rate) return none("unset");
  if (t.kind === "free" || !(price > 0)) return none("free");
  if (x.exempt && price / (Number(t.admits) || 1) <= EXEMPT_UPTO) return none("small");
  const rate = Number(x.rate) / 100;
  if (x.mode === "add") { const gst = paise(price * rate); return { base: price, gst, total: paise(price + gst), why: "" }; }
  const base = paise(price / (1 + rate));
  return { base, gst: paise(price - base), total: price, why: "" };
}
/** GST on the bookings that were not refunded. */
export const gstOn = (d: Draft, orders: Order[]) => paise(orders.filter((o) => !o.refunded).flatMap((o) => o.lines).reduce((n, l) => {
  const t = d.setup.tickets.find((y) => y.id === l.ticket);
  return n + (t ? withTax(d.options.tax, t, l.price).gst * l.count : 0);
}, 0));

/* ---------- Offline payments ---------- */

export type Way = "venue" | "transfer" | "cheque" | "invoice";
export type Offline = { ways: Record<Way, { on: boolean; note: string }>; days: string; all: boolean; to: string[]; /** Bookings marked as paid, with when, and those cancelled. */ paid: Record<string, string>; cancelled: string[] };
export const EMPTY_OFFLINE: Offline = { ways: { venue: { on: false, note: "" }, transfer: { on: false, note: "" }, cheque: { on: false, note: "" }, invoice: { on: false, note: "" } }, days: "3", all: true, to: [], paid: {}, cancelled: [] };
export const WAYS: { way: Way; label: string; hint: string; eg: string }[] = [
  { way: "venue", label: "Pay at the venue", hint: "Cash, UPI or card at the entrance", eg: "Please bring exact change, or pay by UPI at the desk." },
  { way: "transfer", label: "UPI or bank transfer", hint: "Sent straight to you", eg: "Pay to tavaro@examplebank and put your booking number in the note." },
  { way: "cheque", label: "Cheque or demand draft", hint: "Handed over or posted to you", eg: "Make cheques payable to Tavaro Events." },
  { way: "invoice", label: "Pay by invoice", hint: "Useful for companies. You send the invoice yourself", eg: "Invoices are due 7 days after you receive them." },
];
export const waysOn = (o: Offline) => WAYS.filter((w) => o.ways[w.way].on);
/** Everything but paying at the venue has to arrive before the event, so those places are only held for a while. */
export const needsDays = (o: Offline) => waysOn(o).some((w) => w.way !== "venue");
export function offlineProblems(o: Offline): { note?: string; days?: string; to?: string } {
  if (!waysOn(o).length) return {};
  return {
    ...(o.ways.transfer.on && !o.ways.transfer.note.trim() && { note: "Tell guests where to send the money." }),
    ...(needsDays(o) && !(/^\d{1,2}$/.test(o.days.trim()) && Number(o.days) >= 1 && Number(o.days) <= 30) && { days: "Enter 1 to 30 days." }),
    ...(!o.all && !o.to.length && { to: "Choose at least one ticket." }),
  };
}
