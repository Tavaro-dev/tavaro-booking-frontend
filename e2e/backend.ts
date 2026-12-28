/** A pretend booking-backend, just enough for the browser tests. It keeps everything in memory, so each run starts clean. */
import { createServer, type IncomingMessage } from "node:http";
import { randomUUID } from "node:crypto";
import { priceCart } from "../packages/core/src/offer.ts";
import { day, event, sum, Wrong, type Ask, type Row } from "./made.ts";
import { EARLY, labEvents, worldOf, worldRoutes, type World } from "./world.ts";

export const PORT = 4790;
export const STAFF = { email: "organizer@example.com", password: "only-for-these-tests" };

const events = [event("gala", "Winter Gala", 40), event("full", "Sold Out Show", 0, { waitlist: { open: true, each: 2 } })];
/** Kept behind a password, with a code box and questions after booking. It is on no list, so the other tests don't meet it. */
export const SECRET = "only-for-invited-guests";
const secret = { ...event("secret", "Secret Supper", 40, { access: "password" }), codes: true };
const allergy = { id: "allergy", text: "Any allergies?", kind: "short", choices: [], required: false, when: "after", to: null };

const bookings = Array.from({ length: 23 }, (_, i): Row => ({
  id: randomUUID(), code: `TV-${1000 + i}`, status: i === 3 ? "refund_due" : "paid", name: i ? `Guest ${i}` : "Asha Rao", email: `guest${i}@example.com`, phone: `98765432${10 + i}`, total: 50_000, people: 1, arrived: 0,
  startsAt: events[0].slots[0].startsAt, paidAt: day(-i / 24), tickets: "General × 1", paymentId: `pay_${i}`, paidBy: "online", extras: [], answers: [], discount: 0, fee: 0, gst: 7_627, event: "Winter Gala", eventId: "gala", address: "", city: "Hyderabad", state: "", postal: "",
}));
const unpaid = { id: randomUUID(), event: "Winter Gala", eventId: "gala", contactName: "Phone Caller", contactPhone: "9876500000", contactEmail: "caller@example.com", ticketName: "General", quantity: 2, unitPrice: 50_000, total: 100_000, payHours: 1, payBy: day(1), paidAt: null, status: "unpaid", payUrl: "http://localhost/orders/x", tickets: "General × 2", paidBy: "", startsAt: events[0].slots[0].startsAt };
const paid = bookings.filter((b) => b.status === "paid");
const indiaDay = (at: string) => new Date(Date.parse(at) + 5.5 * 3_600_000).toISOString().slice(0, 10);

const orders = new Map<string, Record<string, unknown>>();
const ended = new Set<string>(); // sign-ins that are over
/** Where unfinished events and settings are kept: here, or in the world of whoever asks. */
type Home = { drafts: Map<string, any>; shared: Record<string, unknown> | null };
const main: Home = { drafts: new Map(), shared: null };
const labs = new Map<string, World>(); // by sign-in
let waiting: Record<string, unknown>[] = [];

const summary = (e: (typeof events)[number]) => ({ id: e.id, title: e.title, status: "published", everLive: true, nextDate: e.id === "full" ? day(5) : e.slots[0].startsAt, goesLiveAt: null, organizer: "Tavaro", capacity: 40, sold: e.id === "gala" ? paid.length : 0, revenue: e.id === "gala" ? paid.length * 50_000 : 0, refundsDue: e.id === "gala" ? 1 : 0 });
const page = ({ url }: Ask) => {
  const q = (url.searchParams.get("q") ?? "").toLowerCase(), status = url.searchParams.get("status"), per = Number(url.searchParams.get("per") ?? 10), at = Number(url.searchParams.get("page") ?? 0);
  const found = bookings.filter((b) => (!status || b.status === status) && `${b.name} ${b.code} ${b.email}`.toLowerCase().includes(q));
  return { rows: found.slice(at * per, (at + 1) * per), total: found.length, page: at, sums: { paid: paid.length, refund_due: 1, refunded: 0, cancelled: 0, people: paid.length, week: paid.length, taken: paid.length * 50_000, direct: 0, due: 1, owed: 50_000, asked: 0 }, dates: [{ at: bookings[0].startsAt, people: paid.length, arrived: 0 }] };
};
const view = ({ headers }: Ask) => { const order = orders.get(String(headers["x-order-token"])); if (!order) throw new Wrong(404, "Order not found"); return order; };
const draft = (w: Home, id: string) => { const d = w.drafts.get(id); if (!d) throw new Wrong(404, "Draft not found"); return d; };

const slot = () => ({ id: events[0].slots[0].id, title: "Winter Gala", venue: "Kokapet", startsAt: day(0), today: true, arrived: 0, sold: paid.length, listed: 0, listArrived: 0 });

/** An event of the customer site: the usual ones, or one from a test's own world, made when it is first asked for. */
const onSale = (id: string) => {
  const lab = /^(lab-.+)-show$/.exec(id)?.[1];
  if (lab) worldOf(lab);
  return [...events, secret, ...labEvents()].find((e) => e.id === id);
};

const routes: Record<string, (ask: Ask & { w: Home }) => unknown> = {
  "GET /store/status": () => ({ paymentsOpen: true, provider: "test" }),
  "GET /store/events": () => events,
  "GET /store/events/:id": ({ id, headers }) => (id === "secret" ? { ...secret, locked: headers["x-event-pass"] !== "let-in" } : onSale(id) ?? null),
  "POST /store/events/:id/password": ({ body }) => { if (body.password !== SECRET) throw new Wrong(400, "Wrong password"); return { pass: "let-in" }; },
  "POST /store/events/:id/code": ({ id, body }) => (id.startsWith("lab-") && String(body.code).toUpperCase() === EARLY.name ? { promo: EARLY, ticketTypes: [] } : null),
  "POST /store/events/:id/waitlist": ({ id, body }) => {
    const e = events.find((x) => x.id === id)!;
    if (e.slots[0].left) throw new Wrong(409, "These tickets are on sale now, so you can book them.");
    waiting.push({ id: randomUUID(), name: body.name, email: body.email, phone: "", count: body.count, ticket: "General", startsAt: e.slots[0].startsAt, joinedAt: day(0), state: "waiting", until: null, event: id });
    return { joined: true };
  },
  "POST /store/orders": ({ body }) => {
    const e = [...events, secret, ...labEvents()].find((x) => x.slots.some((s) => s.id === body.slotId))!;
    if (e.id.includes("gone")) throw new Wrong(400, "Sorry, there aren't enough tickets left. Please choose fewer, or another date.");
    const razorpay = e.id.includes("razorpay");
    const lines = body.items.map((x: any) => ({ ...e.ticketTypes.find((t) => t.id === x.ticketTypeId)!, count: x.count }));
    const sums = priceCart(lines, [], { ...e.settings, promos: [EARLY] }, body.code ?? "", "2026-01-01T00:00");
    const token = randomUUID().replaceAll("-", "").repeat(2);
    orders.set(token, {
      id: randomUUID(), code: body.buyer.news === true ? "TV-NEWS" : "TV-9001", status: "pending", total: sums.total, holdExpiresAt: new Date(Date.now() + 600_000).toISOString(), provider: razorpay ? "razorpay" : "test", providerOrderId: razorpay ? "order_pretend" : null, checkout: razorpay ? { key: "rzp_pretend", orderId: "order_pretend" } : null, buyer: body.buyer,
      event: { id: e.id, title: e.title, venue: e.venue, imageSrc: e.imageSrc, imageAlt: e.imageAlt, startsAt: e.slots.find((s) => s.id === body.slotId)!.startsAt, cancelled: false },
      items: lines.map((l: any) => ({ name: l.name, price: l.price, count: l.count })), extras: [], discount: sums.discount, fee: sums.fee, gst: sums.gst, tickets: [], answers: [],
      after: { link: "", done: "See you there.", formNote: "", refundDays: null, gstin: "", organizer: "Tavaro", notes: [], questions: e === secret ? [{ q: allergy, n: 0, of: 1 }] : [], canAnswer: e === secret },
      refund: { until: e.id.includes("lab-ask") ? day(5) : null, state: "" },
    });
    return { id: randomUUID(), token, code: "TV-9001", total: sums.total };
  },
  "GET /store/orders/current": view,
  "POST /store/orders/current/take": (ask) => Object.assign(view(ask), { status: "paid", tickets: [{ code: "R7536K2JNPCS5WED", name: "General", position: 1 }] }),
  "POST /store/orders/current/refund": (ask) => Object.assign(view(ask), { refund: { until: day(5), state: "asked" } }),
  "POST /store/orders/current/pay-test": (ask) => { const o = view(ask); return Object.assign(o, { status: "paid", tickets: [{ code: "R7536K2JNPCS5WED", name: "General", position: 1 }] }); },
  "POST /store/orders/current/verify": (ask) => (ask.body.razorpay_payment_id === "pay_good" ? Object.assign(view(ask), { status: "paid", tickets: [{ code: "R7536K2JNPCS5WED", name: "General", position: 1 }] }) : view(ask)),
  "POST /store/orders/current/answers": (ask) => { Object.assign(view(ask), { answers: ask.body.answers.map((a: object) => ({ ...a, text: allergy.text })) }); },
  "POST /store/orders/current/cancel": (ask) => Object.assign(view(ask), { status: "cancelled" }),

  "POST /auth/login": ({ body }) => {
    const lab = /^(lab-.+)@lab\.example\.com$/.exec(body.email)?.[1];
    if ((!lab && body.email !== STAFF.email) || body.password !== STAFF.password) throw new Wrong(401, "Invalid email or password");
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const accessToken = `x.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.${randomUUID()}`;
    if (lab) labs.set(`Bearer ${accessToken}`, worldOf(lab));
    if (lab?.startsWith("lab-code")) return { codeNeeded: true, challenge: accessToken };
    return { accessToken, refreshToken: "refresh", expiresIn: 3600 };
  },
  "POST /auth/login/code": ({ body }) => { if (body.code !== "123456") throw new Wrong(401, "That code isn't right, or it has run out."); return { accessToken: body.challenge, refreshToken: "refresh", expiresIn: 3600 }; },
  "POST /auth/change-password": ({ body, headers }) => { if (body.currentPassword !== STAFF.password) throw new Wrong(401, "Current password is incorrect"); ended.add(headers.authorization!); }, // signs out, but the password stays, for the other tests
  "GET /store/me": () => ({ id: "me", email: STAFF.email, name: "Olive Organizer", role: "admin" }),
  "GET /store/manage/events": () => events.map(summary),
  "GET /store/manage/events/:id": ({ id }) => {
    const e = events.find((x) => x.id === id);
    if (!e) throw new Wrong(404, "Event not found");
    return { ...e, ...summary(e), imageId: null, slots: e.slots.map((s) => ({ id: s.id, startsAt: s.startsAt, capacity: 40, sold: 0, arrived: 0, held: 0, revenue: 0 })), ticketTypes: e.ticketTypes.map((t) => ({ ...t, sold: 0, revenue: 0, used: false })) };
  },
  "GET /store/manage/events/:id/guest-lists": () => [],
  "GET /store/manage/events/:id/draft": () => ({ draft: null }),
  "GET /store/manage/events/:id/waitlist": ({ id }) => waiting.filter((x) => x.event === id),
  "POST /store/manage/waitlist/:id/offer": ({ id }) => { Object.assign(waiting.find((x) => x.id === id)!, { state: "offered", until: day(0.1) }); },
  "DELETE /store/manage/waitlist/:id": ({ id }) => { waiting = waiting.filter((x) => x.id !== id); },
  "GET /store/manage/bookings/page": page,
  "GET /store/manage/bookings/unpaid": () => [unpaid],
  "GET /store/manage/events/:id/bookings/page": page,
  "POST /store/manage/bookings/:id/cancel": ({ id }) => { if (!bookings.some((b) => b.id === id)) throw new Wrong(404, "Booking not found"); }, // the booking stays as it was, for the other tests
  "GET /store/manage/events/:id/bookings": () => bookings,
  "GET /store/manage/customers": () => { const n = { back: 0, once: bookings.length, quiet: 0, none: 0 }; return { rows: bookings.slice(0, 10), order: bookings.slice(0, 10).map((b) => [b.id]), found: n, all: n, spent: paid.length * 50_000, about: bookings.slice(0, 10).map(() => ({ came: 0, missed: 0, deals: 0, news: null, labels: [] })), choices: { events: [{ id: "gala", title: "Winter Gala" }], cities: ["Hyderabad"], labels: [] } }; },
  "GET /store/manage/report": () => ({
    totals: sum(bookings), days: Object.entries(Object.groupBy(bookings, (b) => indiaDay(b.paidAt))).map(([d, list]) => ({ day: d, ...sum(list!) })), events: [{ id: "gala", title: "Winter Gala", ...sum(bookings) }],
    tickets: [{ event: "Winter Gala", name: "General", sold: paid.length, taken: paid.length * 50_000 }], ways: [{ way: "online", bookings: bookings.length, taken: bookings.length * 50_000 }],
    refunds: bookings.filter((b) => b.status !== "paid").map((b) => ({ code: b.code, name: b.name, event: b.event, eventId: b.eventId, total: b.total, paidAt: b.paidAt, state: "refund_due" })),
  }),
  "GET /store/manage/settings": ({ w }) => ({ data: w.shared }),
  "PATCH /store/manage/settings": ({ body, w }) => { w.shared = { ...w.shared, ...JSON.parse(body.payload) }; return { data: w.shared }; },
  "GET /store/manage/drafts": ({ w }) => [...w.drafts.values()].map(({ id, data, updatedAt }) => ({ id, data, updatedAt, by: "Olive" })),
  "GET /store/manage/drafts/:id": ({ id, w }) => ({ draft: w.drafts.get(id) ?? null }),
  "POST /store/manage/drafts": ({ body, w }) => { const id = randomUUID(); w.drafts.set(id, { id, version: 1, data: JSON.parse(body.data), cover: body.cover ?? "", updatedAt: day(0) }); return { id, version: 1 }; },
  "PUT /store/manage/drafts/:id": ({ id, body, w }) => {
    const d = draft(w, id);
    if (Number(body.version) !== d.version) throw new Wrong(409, "Someone else in your team changed this event while you had it open.");
    Object.assign(d, { version: d.version + 1, data: JSON.parse(body.data), cover: body.cover ?? d.cover });
    return { id, version: d.version };
  },
  "DELETE /store/manage/drafts/:id": ({ id, w }) => { w.drafts.delete(id); },
  "GET /store/staff": () => [{ id: "u1", name: "Olive", email: "organizer@example.com", role: "admin", active: true }],
  "GET /store/gate/slots": () => [slot()],
  "GET /store/gate/slots/:id": slot,
  "POST /store/gate/slots/:id/guests": () => ({ guests: [], more: false }),
};
const tableOf = (from: Record<string, (ask: any) => unknown>) => Object.entries(from).map(([route, answer]) => { const [method, path] = route.split(" "); return { method, path: new RegExp(`^/api/v1${path.replace(":id", "(?<id>[^/]+)")}$`), exact: !path.includes(":"), answer }; }).sort((a, b) => Number(b.exact) - Number(a.exact));
const table = tableOf(routes), lab = [...tableOf(worldRoutes), ...table];
const OPEN = /^\/api\/v1\/(store\/(status|events|orders)|auth)/;

async function bodyOf(req: IncomingMessage, url: URL): Promise<Record<string, any>> {
  if (req.method === "GET") return {};
  const request = new Request(url, { method: "POST", headers: { "content-type": req.headers["content-type"] ?? "text/plain" }, body: Buffer.concat(await Array.fromAsync(req as AsyncIterable<Buffer>)) });
  if (req.headers["content-type"]?.startsWith("multipart/")) return Object.fromEntries(await request.formData());
  const text = await request.text();
  return text ? JSON.parse(text) : {};
}

createServer(async (req, res) => {
  const url = new URL(req.url!, `http://127.0.0.1:${PORT}`);
  const say = (status: number, body: object) => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  try {
    if (url.pathname === "/") return say(200, {});
    if (!OPEN.test(url.pathname) && (!req.headers.authorization || ended.has(req.headers.authorization))) throw new Wrong(401, "Authentication required");
    const w = labs.get(req.headers.authorization ?? "");
    for (const { method, path, answer } of w ? lab : table) {
      const match = req.method === method && path.exec(url.pathname);
      if (match) return say(200, { success: true, data: answer({ w: w ?? main, url, headers: req.headers, id: decodeURIComponent(match.groups?.id ?? ""), body: await bodyOf(req, url) }) ?? null });
    }
    throw new Wrong(404, `Not in e2e/backend.ts: ${req.method} ${url.pathname}`);
  } catch (e) {
    if (!(e instanceof Wrong)) console.error(e);
    say(e instanceof Wrong ? e.status : 500, { success: false, error: { message: e instanceof Error ? e.message : "" } });
  }
}).listen(PORT, "127.0.0.1");
