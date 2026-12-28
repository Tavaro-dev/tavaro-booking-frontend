/** For tests that change things: whoever signs in as `<name>@lab.example.com` gets a venue of their own, so no test meets what another one did. */
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import { SettingsSchema, type BuiltEventSchema, type Promo } from "../packages/core/src/offer.ts";
import type { ListChangeSchema } from "../packages/core/src/rules.ts";
import { day, event, sum, Wrong, type Ask, type Row } from "./made.ts";

type Any = Record<string, any>;
type Ticket = { id: string; code: string; name: string; section: string; position: number; at: string | null };
type Event = ReturnType<typeof event>;
type Status = "draft" | "published" | "cancelled";
type Booked = Row & { gate: Ticket[] };
export type World = ReturnType<typeof make>;

const worlds = new Map<string, World>();
/** Every event of every world, for the customer site. */
export const labEvents = () => [...worlds.values()].flatMap((w) => [...w.events.values()]);

function make(name: string) {
  const show = { ...event(`${name}-show`, "Lantern Walk", 40), codes: true };
  show.slots[0].startsAt = day(0.1); // today's, for the door
  const w = {
    name, events: new Map([[show.id, show]]), status: new Map<string, Status>([[show.id, "published"]]), goes: new Map<string, string>(), places: new Map(show.slots.map((s) => [s.id, 40])),
    rows: [] as Booked[], holds: [] as Any[], lists: [] as Any[], version: 1, waiting: [] as Any[], notes: new Map<string, string>(), labels: new Map<string, string[]>(), stopped: new Set<string>(), show,
    staff: [{ id: "me", name: "Olive Organizer", email: `${name}@lab.example.com`, role: "admin", active: true, blocked: name.startsWith("lab-blocked") ? ["cancel", "refund", "export"] : [], fee: { percent: 3, gst: 18 } }] as Any[], drafts: new Map<string, Any>(), shared: null as Any | null,
  };
  const add = (who: string, code: string, count: number, more: Partial<Row> = {}, section = "") => w.rows.push(row(w, who, code, count, more, section));
  add("Asha Rao", "ASHA", 1);
  add("Ravi Kumar", "RAVI", 3);
  add("Meera Iyer", "MEER", 1, {}, "Balcony");
  add("Kabir Khan", "KABI", 1, { status: "refund_due" });
  add("Divya Reddy", "DIVY", 1, { startsAt: show.slots[1].startsAt });
  if (name.startsWith("lab-asked")) w.rows[0].refundAsk = { at: day(-0.1), note: "My train was cancelled" };
  if (name.startsWith("lab-many")) { // a date every day for two weeks, and more ticket types than one
    show.slots = Array.from({ length: 14 }, (_, i) => newSlot(day(i + 1), 40, w as World));
    show.ticketTypes.push({ ...show.ticketTypes[0], id: randomUUID(), name: "Child" });
  }
  if (name.startsWith("lab-link")) show.ticketTypes[0].rules.fee = true; // guests pay the online fee
  if (name.startsWith("lab-gift")) Object.assign(show.ticketTypes[0], { price: 10_000, rules: { ...show.ticketTypes[0].rules, donation: true } });
  if (name.startsWith("lab-free")) show.ticketTypes[0].price = 0;
  if (name.startsWith("lab-long")) add("Wolfeschlegelsteinhausenbergerdorff".repeat(3), "LONG", 1);
  if (name.startsWith("lab-gst")) w.shared = { tax: { on: true, gstin: "36AAPFU0939F1ZW", name: "Tavaro", rate: "18", mode: "add", exempt: false } };
  if (name.startsWith("lab-full")) { // one with every detail a guest can give, and one who never paid
  add("Nisha Menon", "NISH", 2, {
    total: 104_000, fee: 4_000, discount: 20_000, address: "12 Lake Road", state: "Telangana", postal: "500032", phone: "9988776655",
    extras: [{ name: "Valet parking", price: 20_000, count: 1 }], offers: [{ name: "FRIENDS", tickets: 2 }],
    answers: [{ id: "meal", n: 0, question: "Meal", value: "Vegetarian" }, { id: "meal", n: 1, question: "Meal", value: "No nuts please" }],
    arrived: 1, arrivals: [{ ticket: "General", position: 1, at: day(-0.01), by: "Gopal Gate" }],
  });
  add("Left Lata", "LATA", 2, { status: "unfinished", address: "4 Hill Street", postal: "500001", paidBy: "", paymentId: "", bookUrl: `http://localhost:3101/events/${show.id}` });
  }
  w.waiting.push({ id: randomUUID(), name: "Waiting Wanda", email: "wanda@example.com", phone: "", count: 2, ticket: "General", startsAt: show.slots[1].startsAt, joinedAt: day(-1), state: "waiting", until: null, event: show.id });
  if (name.startsWith("lab-days")) { show.slots = [show.slots[0]]; show.duration = "3 days"; } // one booking for all of them
  return w;
}

/** The tickets of a booking are coded `ASHA-1`, `ASHA-2` and so on, so a test can type them. */
const row = (w: { show: Event }, who: string, code: string, count: number, more: Partial<Row> = {}, section = ""): Booked => ({
  id: randomUUID(), code: `TV-${code}`, status: "paid", name: who, email: `${who.split(" ")[0].toLowerCase()}@example.com`, phone: "9876543210", total: count * 50_000, people: count, arrived: 0,
  startsAt: w.show.slots[0].startsAt, paidAt: day(-1), tickets: `General × ${count}`, paymentId: `pay_${code}`, paidBy: "online", extras: [], answers: [], discount: 0, fee: 0, gst: 0, refundAsk: null, event: w.show.title, eventId: w.show.id,
  address: "", city: "Hyderabad", state: "", postal: "", ...more, gate: Array.from({ length: count }, (_, i) => ({ id: randomUUID(), code: `${code}-${i + 1}`, name: "General", section, position: i + 1, at: null })),
});

export function worldOf(name: string): World {
  if (!worlds.has(name)) worlds.set(name, make(name));
  return worlds.get(name)!;
}

const need = <T>(x: T | undefined, what: string): T => { if (!x) throw new Wrong(404, `${what} not found`); return x; };
const soldOn = (w: World, slot: string) => { const at = [...w.events.values()].flatMap((e) => e.slots).find((s) => s.id === slot)?.startsAt; return w.rows.filter((r) => r.status === "paid" && r.startsAt === at).reduce((n, r) => n + r.people, 0); };
const summary = (w: World, e: Event) => {
  const mine = w.rows.filter((r) => r.eventId === e.id), paid = mine.filter((r) => r.status === "paid");
  return { id: e.id, title: e.title, status: w.status.get(e.id)!, everLive: true, nextDate: e.slots[0]?.startsAt ?? null, goesLiveAt: w.goes.get(e.id) ?? null, organizer: "Tavaro", capacity: e.slots.reduce((n, s) => n + (w.places.get(s.id) ?? 0), 0), sold: paid.reduce((n, r) => n + r.people, 0), revenue: paid.reduce((n, r) => n + r.total, 0), refundsDue: mine.filter((r) => r.status === "refund_due").length };
};
const page = (w: World, { url }: Ask, eventId?: string) => {
  const ask = (k: string) => url.searchParams.get(k) ?? "";
  const all = w.rows.filter((r) => !eventId || r.eventId === eventId), left = all.filter((r) => r.status === "unfinished"), mine = all.filter((r) => r.status !== "unfinished"), of = (s: Row["status"]) => mine.filter((r) => r.status === s);
  const found = (ask("status") === "unfinished" ? left : mine).filter((r) => (!ask("status") || (ask("status") === "asked" ? r.status === "paid" && !!r.refundAsk : r.status === ask("status"))) && `${r.name} ${r.code} ${r.email}`.toLowerCase().includes(ask("q").toLowerCase()));
  const per = Number(ask("per") || 10), at = Number(ask("page") || 0), people = of("paid").reduce((n, r) => n + r.people, 0);
  return {
    rows: found.slice(at * per, (at + 1) * per), total: found.length, page: at, dates: [...new Set(mine.map((r) => r.startsAt))].map((x) => ({ at: x, people: mine.filter((r) => r.startsAt === x).length, arrived: 0 })),
    sums: { paid: of("paid").length, refund_due: of("refund_due").length, refunded: of("refunded").length, cancelled: of("cancelled").length, unfinished: left.length, people, week: people, taken: of("paid").reduce((n, r) => n + r.total, 0), direct: 0, due: of("refund_due").length, owed: of("refund_due").reduce((n, r) => n + r.total, 0), asked: mine.filter((r) => r.status === "paid" && r.refundAsk).length },
  };
};
/** Ravi missed one and Nisha has everything; the rest have only booked. */
const about = (w: World, r: Booked) => ({ came: r.arrived ? 1 : 0, missed: r.name === "Ravi Kumar" ? 1 : 0, deals: r.offers?.length ?? 0, news: r.name === "Nisha Menon" ? !w.stopped.has(r.email) : r.name === "Asha Rao" ? null : false, labels: w.labels.get(r.email) ?? [] });
const known = (w: World) => [...new Set([...w.labels.values()].flat())].sort();
const entries = (w: World, slot: string) => {
  const at = need(w.show.slots.find((s) => s.id === slot), "Date").startsAt;
  return w.rows.filter((r) => r.startsAt === at && r.status === "paid");
};
const listed = (w: World) => w.lists.flatMap((l) => l.guests.map((g: Any) => ({ id: g.id, code: "", list: l.name, name: g.name, extras: [], answers: [], tickets: g.gate })));
const gateSlot = (w: World, id: string) => {
  const s = need(w.show.slots.find((x) => x.id === id), "Date"), tickets = entries(w, id).flatMap((r) => r.gate), guests = listed(w).flatMap((g) => g.tickets as Ticket[]);
  return { id, title: w.show.title, venue: "Kokapet", startsAt: s.startsAt, today: s === w.show.slots[0], arrived: tickets.filter((t) => t.at).length, sold: tickets.length, listed: guests.length, listArrived: guests.filter((t) => t.at).length };
};
const slotOf = (w: World, id: string) => { for (const e of w.events.values()) { const s = e.slots.find((x) => x.id === id); if (s) return { e, s }; } throw new Wrong(404, "Date not found"); };
const ticketOf = (w: World, id: string) => { for (const e of w.events.values()) { const t = e.ticketTypes.find((x) => x.id === id); if (t) return { e, t }; } throw new Wrong(404, "Ticket not found"); };
const newSlot = (startsAt: string, places: number, w: World) => { const s = { id: randomUUID() as string, startsAt, left: places, sold: {}, extras: {}, kept: [] }; w.places.set(s.id, places); return s; };
const fromIndia = (at: string) => new Date(/Z$|[+-]\d\d:\d\d$/.test(at) ? at : `${at}:00+05:30`).toISOString();

function changeLists(w: World, body: Any): Any | null {
  const x = body as z.output<typeof ListChangeSchema>;
  const list = () => need(w.lists.find((l) => l.id === x.id), "Guest list");
  const hold = () => need(w.holds.find((h) => h.id === x.id), "Booking");
  switch (x.do) {
    case "save": if (x.id) Object.assign(list(), { name: x.name, most: x.most }); else w.lists.push({ id: randomUUID(), name: x.name, most: x.most, kind: "free", guests: [] }); return null;
    case "delete": w.lists = w.lists.filter((l) => l.id !== x.id); return null;
    case "add": list().guests.push(...x.guests.map((g) => ({ ...g, id: randomUUID(), arrived: 0, gate: Array.from({ length: g.plus + 1 }, (_, i) => ({ id: randomUUID(), code: "", name: i ? "Extra guest" : "Guest", section: "", position: i + 1, at: null })) }))); return null;
    case "remove": list().guests = list().guests.filter((g: Any) => g.id !== x.guest); return null;
    case "paid": {
      const { e, s } = slotOf(w, x.slotId), total = x.items.reduce((n, i) => n + i.quantity * i.unitPriceMinor, 0), count = x.items.reduce((n, i) => n + i.quantity, 0);
      if (count > w.places.get(s.id)! - soldOn(w, s.id)) throw new Wrong(409, "Not enough places are left on that date.");
      if (x.collect || !total) { w.rows.unshift(row(w, x.contactName, `NEW${w.rows.length}`, count, { email: x.contactEmail, phone: x.contactPhone, total, startsAt: s.startsAt, paidBy: x.paidBy ?? "", paidAt: day(0) })); return null; }
      const payUrl = `http://localhost:3101/orders/${randomUUID()}`;
      w.holds.push({ id: randomUUID(), event: e.title, eventId: e.id, contactName: x.contactName, contactPhone: x.contactPhone, contactEmail: x.contactEmail, ticketName: "General", quantity: count, unitPrice: x.items[0].unitPriceMinor, total, payHours: 1, payBy: new Date(Date.now() + x.payMinutes * 60_000).toISOString(), paidAt: null, status: "unpaid", payUrl, tickets: `General × ${count}`, paidBy: "", startsAt: s.startsAt });
      return { payUrl };
    }
    case "link": return { payUrl: hold().payUrl };
    case "collect": { const h = hold(); w.rows.unshift(row(w, h.contactName, `NEW${w.rows.length}`, h.quantity, { email: h.contactEmail, total: h.total, startsAt: h.startsAt, paidBy: x.paidBy, paidAt: day(0) })); w.holds = w.holds.filter((y) => y !== h); return null; }
    case "cancel": hold(); w.holds = w.holds.filter((h) => h.id !== x.id); return null;
  }
}

const CLASH = "Someone else changed this event after you opened it. Nothing of yours was sent. Open the event again to see their changes, then make yours.";
/** Only what differs from the shared answers in backend.ts. */
export const worldRoutes: Record<string, (ask: Ask & { w: World }) => unknown> = {
  "GET /store/me": ({ w }) => w.staff[0],
  "GET /store/manage/events": ({ w }) => [...w.events.values()].map((e) => summary(w, e)),
  "GET /store/manage/events/:id": ({ w, id }) => {
    const e = need(w.events.get(id), "Event");
    return { ...e, ...summary(w, e), version: String(w.version), imageId: randomUUID(), slots: e.slots.map((s) => ({ id: s.id, startsAt: s.startsAt, capacity: w.places.get(s.id), sold: soldOn(w, s.id), arrived: 0, held: 0, revenue: 0 })), ticketTypes: e.ticketTypes.map((t) => ({ ...t, sold: t === w.show.ticketTypes[0] ? 5 : 0, used: t === w.show.ticketTypes[0], revenue: 0 })) };
  },
  "POST /store/manage/built": ({ w, body }) => {
    const x: z.output<typeof BuiltEventSchema> = JSON.parse(body.payload); // the site checked it before sending
    if (!body.photo) throw new Wrong(400, "Choose the cover photo again.");
    if (x.version && x.version !== String(w.version)) throw new Wrong(409, CLASH);
    w.version++;
    const id = x.id ?? `${w.name}-${x.event.title.toLowerCase().replace(/\W+/g, "-")}`, places = Number(x.capacity);
    const e = { ...event(id, x.event.title, places), venue: x.event.venue, category: x.event.category, description: x.event.description, about: x.event.about };
    e.slots = x.startsAt.map((at) => newSlot(fromIndia(String(at)), places, w));
    e.ticketTypes = x.tickets.map((t) => ({ id: t.id ?? randomUUID(), name: t.input.name, description: t.input.description, price: t.input.price, admits: t.input.admits, quantity: t.input.quantity ?? 1000, rules: t.rules as Event["ticketTypes"][number]["rules"] }));
    e.settings = SettingsSchema.parse(x.settings);
    w.events.set(id, e);
    w.status.set(id, "published");
    if (x.liveAt) w.goes.set(id, fromIndia(x.liveAt)); else w.goes.delete(id);
    return { id, tickets: e.ticketTypes.map((t) => t.id), version: String(w.version) };
  },
  "PATCH /store/manage/events/:id": ({ w, id, body }) => { const e = need(w.events.get(id), "Event"); if (body.version && body.version !== String(w.version)) throw new Wrong(409, CLASH); w.version++; e.title = body.title; },
  "POST /store/manage/events/:id/publish": ({ w, id }) => { need(w.events.get(id), "Event"); w.status.set(id, "published"); },
  "POST /store/manage/events/:id/unpublish": ({ w, id }) => { need(w.events.get(id), "Event"); w.status.set(id, "draft"); },
  "POST /store/manage/events/:id/cancel": ({ w, id }) => { need(w.events.get(id), "Event"); w.status.set(id, "cancelled"); for (const r of w.rows) if (r.eventId === id && r.status === "paid") r.status = "refund_due"; },
  "POST /store/manage/events/:id/slots": ({ w, id, body }) => { need(w.events.get(id), "Event").slots.push(newSlot(fromIndia(body.startsAt), Number(body.capacity), w)); },
  "PATCH /store/manage/slots/:id": ({ w, id, body }) => { slotOf(w, id); if (soldOn(w, id) > body.capacity) throw new Wrong(409, `${soldOn(w, id)} are already booked, so it can't go lower.`); w.places.set(id, Number(body.capacity)); },
  "DELETE /store/manage/slots/:id": ({ w, id }) => { const { e, s } = slotOf(w, id); e.slots.splice(e.slots.indexOf(s), 1); },
  "POST /store/manage/events/:id/tickets": ({ w, id, body }) => { const e = need(w.events.get(id), "Event"); e.ticketTypes.push({ ...e.ticketTypes[0], ...(body as object), id: randomUUID() }); },
  "PATCH /store/manage/tickets/:id": ({ w, id, body }) => { // it starts the event's GST, as the real one does
    const { e } = ticketOf(w, id); if (body.rules?.gst && !e.settings.gstRate && w.shared?.tax?.on) Object.assign(e.settings, { gstRate: Number(w.shared.tax.rate), gstMode: w.shared.tax.mode }); Object.assign(ticketOf(w, id).t, body, { id }); },
  "DELETE /store/manage/tickets/:id": ({ w, id }) => { const { e, t } = ticketOf(w, id); e.ticketTypes.splice(e.ticketTypes.indexOf(t), 1); },
  "GET /store/manage/events/:id/guest-lists": ({ w }) => w.lists.map((l) => ({ ...l, guests: l.guests.map((g: Any) => ({ ...g, arrived: g.gate.filter((t: Ticket) => t.at).length })) })),
  "POST /store/manage/events/:id/guest-lists": ({ w, body }) => changeLists(w, body),
  "GET /store/manage/events/:id/waitlist": ({ w }) => w.waiting,
  "POST /store/manage/waitlist/:id/offer": ({ w, id }) => { Object.assign(need(w.waiting.find((x) => x.id === id), "Person"), { state: "offered", until: day(0.1) }); },
  "DELETE /store/manage/waitlist/:id": ({ w, id }) => { w.waiting = w.waiting.filter((x) => x.id !== id); },
  "GET /store/manage/bookings/page": (ask) => page(ask.w, ask),
  "GET /store/manage/events/:id/bookings/page": (ask) => page(ask.w, ask, ask.id),
  "GET /store/manage/events/:id/bookings": ({ w, id }) => w.rows.filter((r) => r.eventId === id),
  "GET /store/manage/bookings/unpaid": ({ w }) => w.holds,
  "POST /store/manage/bookings/:id/cancel": ({ w, id }) => { const r = need(w.rows.find((x) => x.id === id), "Booking"); r.status = r.total ? "refund_due" : "cancelled"; },
  "POST /store/manage/bookings/:id/refund/decline": ({ w, id }) => { need(w.rows.find((x) => x.id === id && x.refundAsk), "Request").refundAsk = null; },
  "POST /store/manage/bookings/:id/tickets": ({ w, id }) => { need(w.rows.find((x) => x.id === id), "Booking"); },
  "POST /store/manage/bookings/:id/refund": ({ w, id }) => { const r = need(w.rows.find((x) => x.id === id), "Booking"); if (r.status !== "refund_due") throw new Wrong(404, "That no longer exists, or has changed. Please refresh the page."); r.status = "refunded"; return { status: "PROCESSED" }; },
  "POST /store/manage/events/:id/refunds": ({ w, id }) => {
    const owed = () => w.rows.filter((r) => r.eventId === id && r.status === "refund_due" && r.paidBy === "online"), some = owed().slice(0, 2);
    for (const r of some) r.status = "refunded";
    return { sent: some.length, failed: 0, left: owed().length };
  },
  "DELETE /store/manage/customers/:id": ({ w, id }) => { const r = need(w.rows.find((x) => x.id === id), "Booking"); w.rows = w.rows.filter((x) => x.email !== r.email); },
  "PATCH /store/staff/:id/powers": ({ w, id, body }) => { need(w.staff.find((s) => s.id === id), "Person").blocked = body.blocked; },
  "POST /store/manage/bookings/:id/refunded": ({ w, id }) => { const r = need(w.rows.find((x) => x.id === id), "Booking"); if (r.status !== "refund_due") throw new Wrong(409, "No refund is due for this booking."); r.status = "refunded"; },
  "GET /store/manage/bookings/:id/customer-note": ({ w, id }) => ({ note: w.notes.get(id) ?? "" }),
  "PUT /store/manage/bookings/:id/customer-note": ({ w, id, body }) => { w.notes.set(id, body.note); },
  "GET /store/manage/customers": ({ w, url }) => {
    const ask = (k: string) => url.searchParams.get(k) ?? "", mine = w.rows.filter((r) => r.status !== "unfinished");
    const found = mine.filter((r) => {
      const a = about(w, r);
      return `${r.name} ${r.email}`.toLowerCase().includes(ask("q").toLowerCase()) && (!ask("city") || r.city === ask("city")) && (!ask("label") || a.labels.includes(ask("label"))) && r.total >= Number(ask("min")) * 100
        && (!ask("event") || r.eventId === ask("event")) && (!ask("habit") || !!{ came: a.came, missed: a.missed, offer: a.deals, news: a.news }[ask("habit")]);
    });
    const n = (list: Booked[]) => ({ back: 0, once: list.length, quiet: 0, none: 0 });
    return { rows: found, order: found.map((r) => [r.id]), about: found.map((r) => about(w, r)), found: n(found), all: n(mine), spent: mine.reduce((s, r) => s + r.total, 0), choices: { events: [{ id: w.show.id, title: w.show.title }], cities: [...new Set(mine.map((r) => r.city))], labels: known(w) } };
  },
  "GET /store/manage/customers/insights": ({ w }) => ({
    totals: { people: 6, back: 2, came: 3, missed: 1, news: 1, asked: 4 }, cities: [{ city: "Hyderabad", people: 6, back: 2, spent: 404_000 }], events: [{ id: w.show.id, title: w.show.title, people: 6, fresh: 4, came: 3, missed: 1 }],
    months: [{ month: "2026-12", people: 6, fresh: 4 }], offers: [{ name: "FRIENDS", bookings: 1, tickets: 2 }],
  }),
  "GET /store/manage/customers/:id/about": ({ w, id }) => ({ ...about(w, need(w.rows.find((x) => x.id === id), "Booking")), known: known(w) }),
  "PUT /store/manage/customers/:id/labels": ({ w, id, body }) => { w.labels.set(need(w.rows.find((x) => x.id === id), "Booking").email, body.labels); },
  "DELETE /store/manage/customers/:id/news": ({ w, id }) => { w.stopped.add(need(w.rows.find((x) => x.id === id), "Booking").email); },
  "GET /store/manage/customers/:id": ({ w, id }) => { const r = need(w.rows.find((x) => x.id === id), "Booking"); return w.rows.filter((x) => x.email === r.email); },
  "GET /store/manage/report": ({ w }) => ({ totals: sum(w.rows), days: [], events: [], tickets: [], ways: [], refunds: w.rows.filter((r) => r.status !== "paid").map((r) => ({ code: r.code, name: r.name, event: r.event, eventId: r.eventId, total: r.total, paidAt: r.paidAt, state: r.status })) }),
  "PATCH /store/manage/settings": ({ w, body }) => {
    const { saveProfile, ...part } = JSON.parse(body.payload);
    w.shared = { ...w.shared, ...part, ...(saveProfile && { profiles: [...(w.shared?.profiles ?? []).filter((p: Any) => p.id !== saveProfile.id), saveProfile] }) };
    return { data: w.shared };
  },
  "GET /store/staff": ({ w }) => w.staff,
  "POST /store/staff": ({ w, body }) => { if (w.staff.some((s) => s.email === body.email)) throw new Wrong(409, "Someone already uses that email."); w.staff.push({ ...body, id: randomUUID(), active: true }); return { password: "first-Password-1" }; },
  "POST /store/staff/:id/password": ({ w, id }) => { need(w.staff.find((s) => s.id === id), "Person"); return { password: "fresh-Password-2" }; },
  "PATCH /store/staff/:id": ({ w, id, body }) => { Object.assign(need(w.staff.find((s) => s.id === id), "Person"), { active: body.active }); },
  "GET /store/gate/slots": ({ w }) => [gateSlot(w, w.show.slots[0].id)],
  "GET /store/gate/slots/:id": ({ w, id }) => gateSlot(w, id),
  "POST /store/gate/slots/:id/check-in": ({ w, id, body }) => {
    gateSlot(w, id);
    const code = String(body.code).trim().toUpperCase(), r = w.rows.find((x) => x.gate.some((t) => t.code === code)), t = r?.gate.find((x) => x.code === code);
    if (!r || !t) return { outcome: "unknown" };
    if (r.status !== "paid") return { outcome: "cancelled", guest: r.name };
    if (!entries(w, id).includes(r)) return { outcome: "wrong-date", title: r.event, startsAt: r.startsAt };
    if (t.at) return { outcome: "used", guest: r.name, ticket: t.name, at: t.at, secondsAgo: Math.round((Date.now() - Date.parse(t.at)) / 1000), by: "Olive Organizer" };
    t.at = day(0);
    return { outcome: "enter", id: t.id, guest: r.name, ticket: t.name, position: t.position, of: r.gate.length, section: t.section, extras: [], others: r.gate.filter((x) => !x.at).map((x) => x.id) };
  },
  "PUT /store/gate/slots/:id/arrivals": ({ w, id, body }) => [...entries(w, id).flatMap((r) => r.gate), ...listed(w).flatMap((g) => g.tickets as Ticket[])].filter((t) => body.tickets.includes(t.id) && !!t.at !== body.arrived).map((t) => { t.at = body.arrived ? day(0) : null; return t.id; }),
  "POST /store/gate/slots/:id/guests": ({ w, id, body }) => ({
    guests: [...entries(w, id).map((r) => ({ id: r.id, code: r.code, list: "", name: r.name, extras: [], answers: [], tickets: r.gate })), ...listed(w)].filter((g) => `${g.name} ${g.code} ${g.list}`.toLowerCase().includes(body.search.trim().toLowerCase())), more: false,
  }),
};

export const EARLY: Promo = { id: "early", kind: "code", name: "EARLY20", unit: "percent", off: 20, minTickets: 1, get: 1, pay: 1, limit: null, reveal: false, on: null, from: "", to: "" };
