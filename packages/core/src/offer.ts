/** What an event offers besides its dates and prices, and what a booking comes to. The pages and the server share the sums, so they always agree. */
import { z } from "zod";
import { BuiltTicketSchema, EventInputSchema, GuestListSchema, HOLD_MINUTES, MAX_TICKETS } from "./rules.ts";

const key = z.string().min(1).max(40);
const at = z.string().regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})?$/); // India time, compared as text; empty = no limit
const paise = z.number().int().min(0).max(1_000_000_000);
const each = z.number().int().min(1).max(MAX_TICKETS);
const window = { from: at.default(""), to: at.default("") };

export const TicketRulesSchema = z.object({
  key: z.string().max(40).default(""), // the builder's own id, which discounts, add-ons and questions point at
  ...window,
  donation: z.boolean().default(false), // guests choose the amount; the price is the lowest
  hidden: z.boolean().default(false), // until a code shows it
  min: each.default(1), max: each.default(MAX_TICKETS),
  fee: z.boolean().default(false), // the guest pays the payment fee
  gst: z.boolean().default(true), // GST is charged on this ticket unless it was turned off
  showEnd: z.boolean().default(false),
  section: z.string().trim().max(50).default(""), places: z.number().int().min(1).nullable().default(null), // shared by its tickets, for each date
  note: z.string().max(500).default(""), // shown once booked
});
export type TicketRules = z.output<typeof TicketRulesSchema>;

const QuestionSchema = z.object({
  id: key, text: z.string().trim().min(1).max(300), kind: z.enum(["short", "long", "one", "many", "yesno", "number", "date", "agree"]),
  choices: z.array(z.string().trim().min(1).max(200)).max(50), required: z.boolean(), when: z.enum(["before", "after"]), to: z.array(key).nullable(), // null = everyone
});
export type Question = z.output<typeof QuestionSchema>;
const PromoSchema = z.object({
  id: key, kind: z.enum(["code", "standard", "quantity", "bxgy"]), name: z.string().trim().max(60), unit: z.enum(["percent", "amount"]), off: z.number().int().min(0), // percent or paise
  minTickets: each, get: each, pay: each, limit: z.number().int().min(1).nullable(), reveal: z.boolean(), on: z.array(key).nullable(), ...window,
});
export type Promo = z.output<typeof PromoSchema>;
const AddonSchema = z.object({ id: key, name: z.string().trim().min(1).max(60), description: z.string().max(300), note: z.string().max(300), price: paise, quantity: z.number().int().min(0), min: each, max: each, needs: z.string().max(40), ...window });
const DonationSchema = z.object({ id: key, name: z.string().trim().min(1).max(60), description: z.string().max(300), amount: paise.min(100), fixed: z.boolean(), ...window });

/** When people can wait for a sold-out ticket. `on`: the keys of the tickets with their own list, or null for one list once the date is full. */
const WaitSchema = z.object({
  open: z.boolean().default(false), on: z.array(z.string()).nullable().default(null), /** The next in line gets a freed place by itself. */ auto: z.boolean().default(true),
  minutes: z.number().int().min(15).max(10_080).default(180), most: z.number().int().min(1).nullable().default(null), each: z.number().int().min(1).max(MAX_TICKETS).default(1),
  phone: z.boolean().default(false), joined: z.string().max(500).default(""), offered: z.string().max(500).default(""),
});

export const SettingsSchema = z.object({
  access: z.enum(["public", "link", "password"]).default("public"),
  password: z.string().max(300).default(""), // hashed before it is stored
  organizer: z.string().trim().max(120).default(""), kind: z.string().max(60).default(""), tags: z.array(z.string().max(30)).max(10).default([]), pin: z.boolean().default(false),
  refundDays: z.number().int().min(1).max(90).nullable().optional(), // null = no refunds; missing = nothing was said
  link: z.string().max(500).refine((v) => !v || /^https?:\/\//.test(v), "The link to join must start with https://").default(""), // only for guests with a booking
  showLeft: z.boolean().default(false), button: z.enum(["Book tickets", "Reserve a spot"]).default("Book tickets"), endedNote: z.string().max(300).default(""),
  gstin: z.string().max(20).default(""),
  gstRate: z.number().min(0).max(40).default(0), // 0 = no GST
  gstMode: z.enum(["add", "include"]).default("add"),
  gstExempt: z.boolean().default(false),
  minutes: z.number().int().min(5).max(60).default(HOLD_MINUTES), // to pay, once the tickets are held
  formNote: z.string().max(1000).default(""), each: z.boolean().default(false), questions: z.array(QuestionSchema).max(50).default([]), canEdit: z.boolean().default(false),
  done: z.string().max(2000).default(""), // shown once booked
  addons: z.array(AddonSchema).max(50).default([]), donations: z.array(DonationSchema).max(20).default([]), promos: z.array(PromoSchema).max(50).default([]),
  waitlist: WaitSchema.default(WaitSchema.parse({})),
});
export type Settings = z.output<typeof SettingsSchema>;
/** What guests are asked. The only settings that can change without sending the whole event again. */
export const FormSchema = SettingsSchema.pick({ questions: true, each: true, canEdit: true, minutes: true, formNote: true });
export type FormSettings = z.output<typeof FormSchema>;

export const indiaNow = () => new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 16);
export const saleState = (x: { from: string; to: string }, now: string) => (x.from && x.from > now ? "later" : x.to && x.to <= now ? "ended" : "live");

type Priced = { id: string; price: number; count: number; amount?: number; admits?: number; rules: TicketRules };
export type Chosen = { id: string; count: number; amount?: number };
export type Sums = {
  lines: { id: string; price: number; discount: number; promo: string; /** How many of the tickets it is taken off. */ covers: number }[];
  extras: { id: string; name: string; price: number; count: number }[];
  discount: number; fee: number; gst: number; total: number;
};
/** booking-backend sends each limited discount with what is left of it as its limit. */
const leftOf = (promos: Promo[]): Record<string, number> => Object.fromEntries(promos.flatMap((p) => (p.limit === null ? [] : [[p.id, p.limit]])));
type TaxBits = Partial<Pick<Settings, "gstRate" | "gstMode" | "gstExempt">>;

/** In percent: what is added for the payment, and the GST on that. booking-backend sends its own with each event. */
export type FeeRate = { percent: number; gst: number };
/** Razorpay's usual one. */
export const FEE: FeeRate = { percent: 2, gst: 18 };
/** Money the team takes themselves never passes through Razorpay, so it has no fee. */
export const NO_FEE: FeeRate = { percent: 0, gst: 0 };
const feeOn = (amount: number, rate: FeeRate) => Math.round((amount * rate.percent * (100 + rate.gst)) / 10_000);

function off(p: Promo, price: number, count: number): number {
  if (p.kind === "bxgy") return price * Math.floor(count / p.get) * Math.max(0, p.get - p.pay);
  const one = Math.min(price, p.unit === "percent" ? Math.round((price * Math.min(p.off, 100)) / 100) : p.off);
  return one * (p.kind === "quantity" ? Math.max(0, count - p.minTickets + 1) : count);
}

/** GST on one ticket line, in paise. Added on top, or taken from inside the price. ₹500 each person can be exempt for shows. */
function gstOn(net: number, count: number, admits: number, on: boolean, s: TaxBits): number {
  const rate = (s.gstRate ?? 0) / 100;
  if (!on || !(rate > 0) || !(net > 0) || count < 1) return 0;
  if (s.gstExempt && net / count / Math.max(1, admits) <= 50_000) return 0;
  if ((s.gstMode ?? "add") === "include") return net - Math.round(net / (1 + rate));
  return Math.round(net * rate);
}

/** Each kind of ticket gets its best single discount: they never add up. `left` is what remains of a discount with a limit. */
export function priceCart(tickets: Priced[], chosen: Chosen[], s: Pick<Settings, "addons" | "donations" | "promos"> & TaxBits & { fee?: FeeRate }, code: string, now: string, left = leftOf(s.promos)): Sums {
  const room = { ...left };
  const usable = s.promos.filter((p) => saleState(p, now) === "live" && (p.kind !== "code" || (!!code && p.name.toUpperCase() === code.trim().toUpperCase())));
  const lines = tickets.map((t) => {
    if (t.rules.donation) return { id: t.id, price: Math.max(t.price, t.amount ?? t.price), discount: 0, promo: "", covers: 0 };
    const best = usable.filter((p) => (!p.on || p.on.includes(t.rules.key)) && (room[p.id] ?? Infinity) > 0)
      
      // An offer with fewer uses left than tickets is taken off as many as it still covers.
      .map((p) => { const covers = Math.min(t.count, room[p.id] ?? Infinity); return { id: p.id, covers, off: off(p, t.price, covers) }; }).filter((x) => x.off > 0).sort((a, b) => b.off - a.off)[0];
    if (best && best.id in room) room[best.id] -= best.covers;
    return { id: t.id, price: t.price, discount: best?.off ?? 0, promo: best?.id ?? "", covers: best?.covers ?? 0 };
  });
  const extras = chosen.filter((c) => c.count > 0).flatMap((c) => {
    const a = s.addons.find((x) => x.id === c.id);
    if (a) return [{ id: a.id, name: a.name, price: a.price, count: c.count }];
    const d = s.donations.find((x) => x.id === c.id);
    return d ? [{ id: d.id, name: d.name, price: d.fixed ? d.amount : Math.max(100, c.amount ?? d.amount), count: 1 }] : [];
  });
  const net = lines.map((l, i) => l.price * tickets[i].count - l.discount);
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  const added = sum(extras.map((x) => x.price * x.count));
  const gstEach = tickets.map((t, i) => gstOn(net[i], t.count, t.admits ?? 1, t.rules.gst, s));
  const gst = sum(gstEach);
  const gstAdded = (s.gstMode ?? "add") === "add" ? gst : 0;
  // The guest pays it on the tickets set that way, and on the extras once any ticket is.
  const base = sum(net.map((n, i) => tickets[i].rules.fee ? n + ((s.gstMode ?? "add") === "add" ? gstEach[i] : 0) : 0));
  const fee = feeOn(base + (tickets.some((t) => t.rules.fee) ? added : 0), s.fee ?? FEE);
  return { lines, extras, fee, gst, discount: sum(lines.map((l) => l.discount)), total: sum(net) + gstAdded + added + fee };
}

/** The questions to ask, once a booking or once for each ticket they are about. `n` counts from 0. */
export function asked(s: Pick<Settings, "questions" | "each">, tickets: { key: string; count: number }[], when: Question["when"]): { q: Question; n: number; of: number }[] {
  return s.questions.filter((q) => q.when === when).flatMap((q) => {
    const about = tickets.filter((t) => !q.to || q.to.includes(t.key)).reduce((n, t) => n + t.count, 0);
    const of = about && !s.each ? 1 : about;
    return Array.from({ length: of }, (_, n) => ({ q, n, of }));
  });
}

export type Answer = { id: string; n: number; question: string; value: string };
export const AnswersSchema = z.array(z.object({ id: key, n: z.number().int().min(0).max(MAX_TICKETS), value: z.string().trim().max(1000) })).max(500);

/** A whole event as the builder sends it. `id` on the event or a ticket: the one here it was saved as before. */
export const BuiltEventSchema = z.object({
  id: z.string().max(80).nullable(),
  version: z.string().max(60).optional(), // the event as it was when this was made from it, so nobody's change is written over
  event: EventInputSchema,
  capacity: z.string(), // for each date; checked with the date
  startsAt: z.array(z.string()).max(400),
  tickets: z.array(z.object({ id: z.uuid().nullable(), input: BuiltTicketSchema, rules: TicketRulesSchema })).max(50),
  settings: SettingsSchema,
  liveAt: at, // empty = now
  lists: z.array(GuestListSchema).max(50).default([]), // guest lists, taken the first time only
});
export type BuiltEvent = z.input<typeof BuiltEventSchema>;
