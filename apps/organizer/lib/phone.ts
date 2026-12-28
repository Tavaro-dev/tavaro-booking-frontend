import { indiaNow, NO_FEE, priceCart, type FeeRate } from "@tavaro/core/offer";
import type { EventAdmin } from "@tavaro/core/organizer";
import { PAID_BY } from "@tavaro/core/rules";

export type Gst = Pick<EventAdmin["settings"], "gstRate" | "gstMode" | "gstExempt">;
export type Line = { type: EventAdmin["ticketTypes"][number]; count: number; price: number };

/** What the caller pays, worked out as the booking system does: GST may come on top of the agreed price, and `fee` only when they pay online. */
export const phoneSums = (lines: Line[], gst: Gst, fee: FeeRate = NO_FEE) =>
  priceCart(lines.map(({ type, count, price }) => ({ ...type, price, amount: price, count })), [], { ...gst, fee, addons: [], donations: [], promos: [] }, "", indiaNow());

/** "12.50" as 1250 paise, or null when it isn't a price. */
export function paise(text: string): number | null {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(text.trim())) return null;
  const n = Math.round(Number(text) * 100);
  return n === 0 || n >= 100 ? n : null;
}

export const phoneOk = (v: string) => {
  const digits = v.replace(/\D/g, "").length;
  return /^\+?[\d\s().-]+$/.test(v.trim()) && digits >= 7 && digits <= 15 && !/^(\d)\1*$/.test(v.replace(/\D/g, ""));
};

/** Opens WhatsApp on a chat with them, the message typed but not sent. A number without a country is Indian. */
export function whatsapp(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, "").replace(/^0+/, "");
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}?text=${encodeURIComponent(text)}`;
}

/** How a booking was paid, for people. Empty for a free one. */
export const paidByText = (by: string) => (by === "online" ? "Online, with Razorpay" : by === "offline" ? "To you directly" : (PAID_BY[by as keyof typeof PAID_BY] ?? ""));
export const paidDirect = (by: string) => !!by && by !== "online";

/** How long someone still has to pay, rounded down so nobody is promised more. `soon`: worth a call now. */
export function timeLeft(payBy: string, now = Date.now()): { text: string; soon: boolean } {
  const minutes = Math.max(0, Math.floor((Date.parse(payBy) - now) / 60_000));
  const [n, unit] = minutes < 120 ? [minutes, "minute"] : minutes < 48 * 60 ? [Math.floor(minutes / 60), "hour"] : [Math.floor(minutes / 1440), "day"];
  return { text: `${n} ${unit}${n === 1 ? "" : "s"} left`, soon: minutes < 30 };
}

/** What someone can still be booked on. Undefined when there is nothing. */
export function shopOf(event: EventAdmin) {
  const slots = event.slots.filter((s) => s.startsAt.getTime() > Date.now());
  return event.status !== "cancelled" && slots.length && event.ticketTypes.length ? { id: event.id, event: event.title, slots, tickets: event.ticketTypes, gst: event.settings as Gst } : undefined;
}
