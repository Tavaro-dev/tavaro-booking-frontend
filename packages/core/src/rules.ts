/** Booking rules shared by the browser and the server. Nothing here may import server code. */
import { z } from "zod";

import type { Settings, TicketRules } from "./offer.ts";

export const MAX_TICKETS = 10; // per order
export const MAX_AMOUNT = 100_000_000; // in paise, where the guest chooses the amount
export const HOLD_MINUTES = 10;

/** `pattern` attributes for the form; the schema below repeats the check on the server. */
export const TEXT_PATTERN = ".*\\S.*";
export const PHONE_PATTERN = "(?!\\D*(\\d)(?:\\D*\\1)*\\D*$)\\s*\\+?[0-9 \\(\\)\\.\\-]{7,20}\\s*";
export const POSTAL_PATTERN = "\\s*[1-9][0-9]{5}\\s*";

const text = (label: string, max: number) => z.string().trim().min(1, `${label} is required`).max(max);

export const BuyerSchema = z.strictObject({
  name: text("Name", 100),
  email: z.string().trim().max(100).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please enter a valid email"),
  phone: z.string().trim().max(50).refine((v) => {
    const digits = v.replace(/\D/g, "").length;
    return /^\+?[\d\s().-]+$/.test(v) && digits >= 7 && digits <= 15 && !/^(\d)\1*$/.test(v.replace(/\D/g, "")); // nor one digit over and over
  }, "Please enter a valid phone number"),
  address: text("Address", 300),
  city: text("City", 100),
  state: text("State", 100),
  postal: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Please enter a 6-digit PIN code"),
  /** They ticked the box for news and offers. */
  news: z.boolean().optional(),
});
export type Buyer = z.infer<typeof BuyerSchema>;

export const OrderRequestSchema = z.strictObject({
  slotId: z.uuid(),
  items: z
    .array(z.strictObject({ ticketTypeId: z.uuid(), count: z.number().int().min(1).max(MAX_TICKETS), amount: z.number().int().min(0).max(MAX_AMOUNT).optional() }))
    .min(1)
    .refine((items) => new Set(items.map((i) => i.ticketTypeId)).size === items.length, "Duplicate ticket type")
    .refine((items) => items.reduce((n, i) => n + i.count, 0) <= MAX_TICKETS, `At most ${MAX_TICKETS} tickets per booking`),
  buyer: BuyerSchema,
  extras: z.array(z.strictObject({ id: z.string().max(40), count: z.number().int().min(1).max(MAX_TICKETS), amount: z.number().int().min(0).max(MAX_AMOUNT).optional() })).max(70).default([]),
  code: z.string().max(60).default(""),
  answers: z.array(z.strictObject({ id: z.string().max(40), n: z.number().int().min(0).max(MAX_TICKETS), value: z.string().trim().max(1000) })).max(500).default([]),
});
export type OrderRequest = z.infer<typeof OrderRequestSchema>;

export type TicketType = { id: string; name: string; description: string; price: number; admits: number; quantity: number | null; rules: TicketRules };
/** `left` is in people; `sold` is tickets sold or held, by ticket type. */
export type Slot = { id: string; startsAt: string; left: number; sold: Record<string, number>; /** Add-ons sold or held. */ extras: Record<string, number>; /** Tickets with a free place that goes to someone on the waitlist first. */ kept?: string[] };
export type EventInfo = {
  id: string;
  title: string;
  description: string;
  about: string;
  category: string;
  venue: string;
  duration: string | null;
  imageSrc: string; // a path on the booking site
  imageAlt: string;
  slots: Slot[];
  ticketTypes: TicketType[]; // without the hidden ones
  settings: Settings;
  codes: boolean; // there is a code a guest could type
  locked: boolean; // a password event that this browser has not opened
};

/** How many of `type` are still free, given the rest of the cart (`counts`: tickets by type). */
export function ticketsLeft(type: TicketType, types: readonly TicketType[], slot: Slot, counts: Record<string, number> = {}): number {
  if (slot.kept?.includes(type.id)) return 0;
  const { section, places } = type.rules;
  const inCart = (t: TicketType) => (t.id === type.id ? 0 : (counts[t.id] ?? 0));
  const people = types.reduce((n, t) => n + inCart(t) * t.admits, 0);
  const ofType = type.quantity === null ? Infinity : type.quantity - (slot.sold[type.id] ?? 0);
  const inSection = section && places !== null
    ? places - types.filter((t) => t.rules.section === section).reduce((n, t) => n + ((slot.sold[t.id] ?? 0) + inCart(t)) * t.admits, 0) : Infinity;
  return Math.max(0, Math.min(ofType, Math.floor(Math.min(slot.left - people, inSection) / type.admits)));
}

/** Whether someone can wait for `type`: it is gone, or for one list over all tickets, the whole date is. */
export const canWait = (type: TicketType, types: readonly TicketType[], slot: Slot, { open, on }: Settings["waitlist"]) =>
  open && (on ? on.includes(type.rules.key) && !ticketsLeft(type, types, slot) : slot.left === 0);

/** How many of `type` can be in the cart, given the rest of it. */
export function maxCount(type: TicketType, types: readonly TicketType[], slot: Slot, counts: Record<string, number>): number {
  const others = types.reduce((n, t) => n + (t.id === type.id ? 0 : (counts[t.id] ?? 0)), 0);
  const most = Math.max(0, Math.min(MAX_TICKETS - others, type.rules.max, ticketsLeft(type, types, slot, counts)));
  return most < type.rules.min ? 0 : most;
}

/** What an admin can switch off for someone in the office. */
export const POWERS = ["cancel", "refund", "export"] as const;
export type Power = (typeof POWERS)[number];
export type Role = "admin" | "organizer" | "gate";

/** What the organizer types in. Form values arrive as text. */
const whole = (label: string, min: number, max: number) =>
  z.string().trim().regex(/^\d+$/, `${label} must be a whole number`).transform(Number).refine((n) => n >= min && n <= max, `${label} must be from ${min} to ${max}`);

export const EventInputSchema = z.object({
  title: text("Title", 120),
  category: text("Category", 60),
  venue: text("Venue", 120),
  duration: z.string().trim().max(60),
  description: text("Short description", 300),
  about: text("About", 5000),
  imageAlt: text("Photo description", 200),
});

export const SlotInputSchema = z.object({
  startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Choose a date and time").transform((v) => new Date(`${v}:00+05:30`)).refine((d) => d.getTime() > Date.now(), "Choose a date and time still to come"),
  capacity: whole("Capacity", 1, 100_000),
});

export const TicketTypeInputSchema = z.object({
  name: text("Name", 80),
  description: z.string().trim().max(200),
  price: z.string().trim().regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter the price in rupees, e.g. 800").transform((v) => Math.round(Number(v) * 100)).refine((n) => n >= 100, "The price must be at least ₹1"),
  admits: whole("People per ticket", 1, 20),
  quantity: z.string().trim().transform((v) => v || null).pipe(whole("Quantity", 0, 100_000).nullable()),
});
/** From the builder a ticket can also be free. */
export const BuiltTicketSchema = TicketTypeInputSchema.extend({
  price: z.string().regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter the price in rupees, e.g. 800").transform((v) => Math.round(Number(v) * 100)).refine((n) => n === 0 || n >= 100, "The price must be at least ₹1, or free"),
});


const listed = z.object({ name: text("Name", 100), email: z.string().trim().max(100).regex(/^([^\s@]+@[^\s@]+\.[^\s@]+)?$/, "The email isn't complete"), plus: z.number().int().min(0).max(20) });
const listInfo = { name: text("Name of the list", 60), most: z.number().int().min(1).max(99_999).nullable() };
export const GuestListSchema = z.object({ ...listInfo, guests: z.array(listed).max(2000) });
/** How money the team collected themselves can reach them. */
export const PAID_BY = { cash: "Cash", upi: "UPI", bank: "Bank transfer", cheque: "Cheque" } as const;
export type PaidBy = keyof typeof PAID_BY;
const paidBy = z.enum(["cash", "upi", "bank", "cheque"], "Choose how they paid.");
/** One change to an event's guest lists. `id` is the list's, empty for a new one. */
export const ListChangeSchema = z.discriminatedUnion("do", [
  z.object({ do: z.literal("save"), id: z.string(), ...listInfo }),
  z.object({ do: z.literal("delete"), id: z.string() }),
  z.object({ do: z.literal("add"), id: z.string(), guests: z.array(listed).min(1).max(2000) }),
  z.object({ do: z.literal("remove"), id: z.string(), guest: z.string() }),
  z.object({
    do: z.literal("paid"),
    id: z.union([z.literal(""), z.uuid()], "That no longer exists, or has changed. Please refresh the page."), // empty: the event's own list of phone bookings
    contactName: text("Ticket hold name", 100),
    contactPhone: z.string().trim().max(50).refine((v) => {
      const digits = v.replace(/\D/g, "").length;
      return /^\+?[\d\s().-]+$/.test(v) && digits >= 7 && digits <= 15 && !/^(\d)\1*$/.test(v.replace(/\D/g, "")); // nor one digit over and over
    }, "Enter a full phone number."),
    contactEmail: z.string().trim().toLowerCase().max(100).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a full email address, like name@example.com."),
    slotId: z.uuid("Choose a date."),
    items: z.array(z.object({
      ticketTypeId: z.uuid("Select a ticket."),
      quantity: z.number().int().min(1).max(1000),
      unitPriceMinor: z.number().int().min(0).refine((n) => n === 0 || n >= 100, "The price must be at least ₹1, or free"),
    })).min(1, "Select a ticket."),
    payMinutes: z.number().int().min(10).max(120),
    collect: z.boolean(),
    paidBy: paidBy.nullable(),
  }),
  z.object({ do: z.literal("link"), id: z.string() }),
  z.object({ do: z.literal("collect"), id: z.string(), paidBy }),
  z.object({ do: z.literal("cancel"), id: z.string() }),
]);
export type ListChange = z.input<typeof ListChangeSchema>;
/** Turn on once booking-backend has the endpoints in docs/backend-gate-guests.md: guest lists, and finding, letting in and undoing guests at the gate. */
export const GUESTS_READY: boolean = true;

export const StaffInputSchema = z.object({
  name: text("Name", 100),
  email: z.string().trim().toLowerCase().max(100).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please enter a valid email"),
  role: z.enum(["admin", "organizer", "gate"]),
});
