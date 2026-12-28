import assert from "node:assert/strict";
import { test } from "node:test";
import { BuiltEventSchema, FormSchema } from "@tavaro/core/offer";
import type { Draft } from "./draft.ts";
import * as C from "./connect.ts";
import type { EventAdmin } from "@tavaro/core/organizer";
import { EMPTY } from "./draft.ts";
import { blockers } from "./publish.ts";
import { DEFAULTS } from "./settings.ts";
import { newQuestion } from "./options.ts";
import * as T from "./tickets.ts";

const NOW = "2026-12-23T12:00";
const a: T.Ticket = { ...T.newTicket("paid"), id: "a", name: "General", price: "1000", quantity: "150" };
const pass: T.Ticket = { ...a, id: "b", name: "Couple", price: "1800.50", quantity: "60", admits: "2" };
const setup: T.Setup = { ...T.EMPTY_SETUP, tickets: [a, pass] };
const event = (part: Partial<Draft> = {}, pub: Partial<Draft["pub"]> = {}): Draft => ({ ...EMPTY, title: "Concert", summary: "One night.", cover: "data:x", startDate: "2027-01-31", place: "Kokapet", setup, ...part, pub: { ...EMPTY.pub, kind: "Concert", category: "Wellness", ...pub } });
const toWire = (x: unknown) => JSON.parse(JSON.stringify(x));
const stops = (d: Draft) => C.siteStops(d, NOW).map((x) => x.text).join(" ");

test("an event goes across whole", () => {
  const x = C.toSite(event({}, { site: "concert", siteTickets: { b: "saved" } }));
  assert.deepEqual([x.id, x.capacity, x.startsAt], ["concert", "270", ["2027-01-31T18:00"]]);
  assert.deepEqual([x.event.about, x.event.duration, x.event.venue], ["One night.", "4 hours", "Kokapet"]);
  assert.deepEqual(x.tickets.map((t) => [t.id, t.input.name, t.input.price, t.input.quantity, t.input.admits]), [[null, "General", "1000", "150", "1"], ["saved", "Couple", "1800.5", "60", "2"]]);
});

test("held tickets are not sold, and hidden ones stay private", () => {
  const x = C.toSite(event({ setup: { ...setup, tickets: [{ ...a, hidden: true }, pass], holds: [{ id: "h", name: "Press", ticket: "b", count: "10" }] } }));
  assert.deepEqual([x.tickets.map((t) => [t.input.name, t.input.quantity, t.rules.hidden]), x.capacity], [[["General", "150", true], ["Couple", "50", false]], "250"]);
});

test("GST is sent separately from the ticket price", () => {
  const tax = { ...EMPTY.options.tax, on: true, rate: "18" };
  const x = C.toSite(event({ options: { ...EMPTY.options, tax } }));
  assert.equal(x.tickets[0].input.price, "1000");
  assert.equal(x.tickets[0].rules.gst, true);
  assert.equal(x.settings.gstRate, 18);
  assert.equal(C.toSite(event({ options: { ...EMPTY.options, tax }, setup: { ...setup, tickets: [{ ...a, gst: false }, pass] } })).tickets[0].rules.gst, false);
  const cheap = C.toSite(event({ options: { ...EMPTY.options, tax: { ...tax, exempt: true } }, setup: { ...setup, tickets: [{ ...a, price: "10" }] } }));
  assert.equal(cheap.tickets[0].rules.gst, true);
  assert.equal(cheap.settings.gstExempt, true);
});

test("guest lists made in a trial go across, and changing them later is not a change to send", () => {
  const guests = { ...EMPTY.guests, lists: [{ id: "l", name: "Press", limit: "5", guests: [{ id: "g", name: "Asha", email: "", plus: 1 }] }, { id: "m", name: "Friends", limit: "", guests: [] }] };
  assert.deepEqual(C.toSite(event({ guests })).lists, [{ name: "Press", most: 5, guests: [{ name: "Asha", email: "", plus: 1 }] }, { name: "Friends", most: null, guests: [] }]);
  assert.equal(C.markOf(event({ guests })), C.markOf(event()));
});

test("how long it lasts", () => {
  assert.equal(C.lasts(event({ startTime: "22:30", endTime: "00:00" })), "1 hour 30 minutes");
  assert.equal(C.lasts(event({ type: "days", endDate: "2027-02-02" })), "3 days");
  assert.deepEqual(C.toSite(event({ type: "recurring", dates: ["2027-03-06", "2027-03-13"] })).startsAt, ["2027-03-06T18:00", "2027-03-13T18:00"]);
});

test("what the builder allows, the booking system accepts", () => {
  const all = event({
    where: "online", link: "https://meet.example/x", lineup: ["Asha"], faqs: [{ q: "Parking?", a: "Yes" }],
    setup: {
      ...setup, sections: [{ id: "s", name: "Balcony", capacity: "50" }], showLeft: true,
      tickets: [{ ...a, section: "s", from: "2027-01-01T10:00" }, { ...pass, kind: "free", price: "" }, { ...a, id: "c", name: "Give", kind: "donation", price: "" }, { ...a, id: "d", name: "VIP", hidden: true }],
      addons: [{ ...T.newAddon(), name: "Parking", quantity: "5", price: "99.50", needs: "a" }, { ...T.newAddon(), name: "Secret", quantity: "5", hidden: true }],
      donations: [{ ...T.newDonation(), amount: "500", mode: "suggested" }],
      promos: [{ ...T.newPromo("code"), name: "VIP1", off: "", reveal: true }, { ...T.newPromo("standard"), name: "Early", unit: "amount", off: "50", all: false, to: ["a"], limit: "20" }, { ...T.newPromo("quantity"), name: "Group" }, { ...T.newPromo("bxgy"), name: "4 for 3" }],
    },
    options: { ...EMPTY.options, form: { ...EMPTY.options.form, who: "each", questions: [{ ...newQuestion("Food"), kind: "one", choices: ["Veg", "Jain"], all: false, to: ["a"] }] } },
  }, { access: "password", password: "moonlight", when: "later", at: "2027-01-02T10:00", tags: ["music"], refunds: "no" });
  assert.equal(stops(all), "");
  const x = BuiltEventSchema.parse(toWire(C.toSite(all)));
  assert.deepEqual(x.tickets.map((t) => [t.input.price, t.rules.section, t.rules.donation]), [[100000, "Balcony", false], [0, "", false], [0, "", true], [100000, "", false]]);
  assert.deepEqual([x.settings.addons.map((y) => [y.name, y.price]), x.settings.promos.map((y) => y.off), x.settings.refundDays, x.liveAt], [[["Parking", 9950]], [0, 5000, 20, 0], null, "2027-01-02T10:00"]);
});

test("a ticket sold only at the door isn't sent", () => assert.match(stops(event({ setup: { ...setup, tickets: [{ ...a, channel: "At the door only" }] } })), /online/));

test("a change after publishing is noticed, saving it is not", () => {
  const d = event();
  assert.equal(C.markOf(d), C.markOf(event({}, { site: "concert", siteTickets: { a: "1" }, liveAt: NOW })));
  assert.notEqual(C.markOf(d), C.markOf(event({ startTime: "19:00" })));
});

test("what guests don't get yet is said", () => assert.deepEqual(C.notYet(event({ setup: { ...setup, qr: "24" } })).map((x) => x.split(".")[0]), ["QR codes sent later"]));

test("a live event's order form opens as it was sent", () => {
  const form = { who: "each" as const, canEdit: false, minutes: "20", note: "Names as on ID.", questions: [
    { ...newQuestion("Meal"), kind: "one" as const, choices: ["Veg", "Jain"], required: true, when: "before" as const },
    { ...newQuestion("Table"), all: false, to: ["b"] },
  ] };
  const sent = toWire(C.formOf(form));
  assert.deepEqual(FormSchema.parse(sent), sent);
  assert.deepEqual(C.formFrom(sent), form);
});

const tid = (i: number) => `00000000-0000-4000-8000-00000000000${i}`;
/** The event as the booking system gives it back after `d` was published. */
const served = (d: Draft, part: Partial<EventAdmin> = {}): EventAdmin => {
  const x = BuiltEventSchema.parse(toWire(C.toSite(d)));
  return {
    id: "concert", status: "published", imageId: "photo", ...x.event, goesLiveAt: x.liveAt ? new Date(`${x.liveAt}:00+05:30`) : null, settings: { ...x.settings, password: x.settings.password && "set" },
    slots: x.startsAt.map((at, i) => ({ id: `s${i}`, startsAt: new Date(`${at}:00+05:30`), capacity: Number(x.capacity), sold: 0, arrived: 0, held: 0, revenue: 0 })),
    ticketTypes: x.tickets.map((t, i) => ({ id: tid(i), ...t.input, rules: t.rules, sold: 0, revenue: 0, used: false })), ...part,
  };
};
const reopen = (e: EventAdmin, s = DEFAULTS) => C.fromSite(e, s, "data:x", NOW);
/** What a second send would change: nothing but the ids it now has. */
const plain = (d: Draft) => { const { event: e, capacity, startsAt, liveAt, settings, tickets } = BuiltEventSchema.parse(toWire(C.toSite(d))); return { e, capacity, startsAt, liveAt, settings: { ...settings, password: "" }, tickets: tickets.map(({ input, rules }) => ({ input, rules })) }; };

const full = event({
  overview: "Come early.", age: "18 and over", lineup: ["Asha"], faqs: [{ q: "Parking?", a: "Yes" }], type: "recurring", dates: ["2027-01-30", "2027-01-31"], startTime: "22:30", endTime: "00:15",
  setup: {
    ...setup, capacity: "90", sections: [{ id: "s", name: "Balcony", capacity: "50" }], showLeft: true, button: "Reserve a spot", endedNote: "See you next time.",
    tickets: [{ ...a, section: "s", from: "2027-01-01T10:00", description: "By the stage", min: "2", max: "4", coverFee: true }, { ...pass, kind: "free", price: "" }, { ...a, id: "c", name: "Give", kind: "donation", price: "" }, { ...a, id: "d", name: "VIP", hidden: true, gst: false, showEnd: false }],
    addons: [{ ...T.newAddon(), name: "Parking", quantity: "5", price: "99.50", needs: "a", note: "Gate 2" }],
    donations: [{ ...T.newDonation(), amount: "500", mode: "suggested" }],
    promos: [{ ...T.newPromo("code"), name: "VIP1", off: "", reveal: true }, { ...T.newPromo("standard"), name: "Early", unit: "amount", off: "50.50", all: false, to: ["a"], limit: "20", until: "2027-01-10T10:00" }, { ...T.newPromo("quantity"), name: "Group" }, { ...T.newPromo("bxgy"), name: "4 for 3" }],
  },
  options: {
    ...EMPTY.options, tax: { ...EMPTY.options.tax, on: true, name: "Tavaro", gstin: "27AAPFU0939F1ZV", rate: "5", mode: "include", exempt: true }, confirm: { ...EMPTY.options.confirm, page: "Thank you", perTicket: true, byTicket: { b: "Bring ID" } },
    form: { ...EMPTY.options.form, who: "each", minutes: "15", note: "Hi", canEdit: false, questions: [{ ...newQuestion("Food"), kind: "one", choices: ["Veg", "Jain"], all: false, to: ["a"] }] },
  },
}, { when: "later", at: "2027-01-02T10:00", tags: ["music"], refunds: "no", pin: true, organizer: "Golden Society" });

test("an event opened in the builder and sent back is unchanged", () => {
  const long = event({ type: "days", endDate: "2027-02-02" });
  for (const d of [event(), full, long, event({ where: "online", link: "https://meet.example/x" }), event({ where: "tba" }), event({ endTime: "" }), event({ setup: { ...setup, tickets: [{ ...a, kind: "free", price: "" }] } })]) {
    const back = reopen(served(d));
    assert.deepEqual(plain(back), plain(d));
    assert.deepEqual([back.pub.site, C.siteStops(back, NOW).map((x) => x.text), back.pub.sent === C.markOf(back)], ["concert", [], true]);
  }
  assert.deepEqual(reopen(served(event())).pub.siteTickets, { a: tid(0), b: tid(1) });
  assert.equal(reopen(served(event())).setup.capacity, ""); // follows the tickets, as it did
});

test("a change made after opening is one to send", () => {
  const d = reopen(served(event()));
  assert.notEqual(C.markOf({ ...d, title: "Gala" }), d.pub.sent);
  assert.equal(C.toSite({ ...d, title: "Gala" }).id, "concert");
});

test("a draft event stays one until it is published", () => {
  assert.equal(reopen(served(event(), { status: "draft" })).pub.liveAt, "");
  assert.notEqual(reopen(served(event())).pub.liveAt, "");
});

test("words the builder has no box for are kept until they are replaced", () => {
  const e = served(event(), { duration: "Till late", imageAlt: "Dancers under lights" });
  const d = reopen(e);
  assert.deepEqual([C.toSite(d).event.duration, C.toSite(d).event.imageAlt], ["Till late", "Dancers under lights"]);
  assert.equal(C.toSite({ ...d, endTime: "20:00" }).event.duration, "2 hours");
  assert.equal(C.toSite({ ...d, cover: "data:another" }).event.imageAlt, "Photo for Concert");
});

test("a password stays when it isn't typed again", () => {
  const d = reopen(served(event({}, { access: "password", password: "moonlight" })));
  assert.deepEqual([C.toSite(d).settings.access, C.toSite(d).settings.password, blockers(d, NOW)], ["password", "", []]);
  assert.match(stops({ ...d, pub: { ...d.pub, password: "abc" } }), /at least 4/);
});

test("the event's own GST wins over the account's settings", () => {
  const s = { ...DEFAULTS, tax: { ...DEFAULTS.tax, on: true, rate: "18" } };
  assert.equal(C.toSite(reopen(served(event()), s)).settings.gstRate, 0);
  assert.equal(C.toSite(reopen(served(full), DEFAULTS)).settings.gstRate, 5);
});

test("a ticket without a limit or a key can still be opened", () => {
  const e = served(event());
  const [t] = e.ticketTypes;
  const d = reopen({ ...e, ticketTypes: [{ ...t, quantity: null, rules: { ...t.rules, key: "" } }] });
  assert.deepEqual([d.setup.tickets[0].id, d.setup.tickets[0].quantity, stops(d)], [tid(0), "270", ""]);
});

test("only dates with the same time and places fit the builder", () => {
  const e = served(event({ type: "recurring", dates: ["2027-03-06", "2027-03-13"] }));
  const second = (part: object) => ({ ...e, slots: [e.slots[0], { ...e.slots[1], ...part }] });
  assert.equal(C.oneShape(e, NOW), true);
  assert.equal(C.oneShape(second({ capacity: 5 }), NOW), false);
  assert.equal(C.oneShape(second({ startsAt: new Date("2027-03-13T19:00:00+05:30") }), NOW), false);
  assert.equal(C.oneShape(second({ startsAt: new Date("2026-03-13T19:00:00+05:30") }), NOW), true); // over, so sending leaves it alone
  assert.deepEqual(C.toSite(reopen(second({ startsAt: new Date("2026-03-13T19:00:00+05:30") }))).startsAt, ["2027-03-06T18:00"]);
});

test("the saved draft is used while the booking system still has the same", () => {
  const mine = event({ faqs: [{ q: "Parking?", a: "Yes" }] }, { site: "concert" });
  assert.equal(C.sameOnSite(mine, reopen(served(mine))), true);
  assert.equal(C.sameOnSite(mine, reopen(served(mine, { title: "Changed on its page" }))), false);
});

test("the waitlist goes across and comes back, and an event without one is sent as before", () => {
  assert.equal("waitlist" in C.toSite(event()).settings, false);
  const waitlist = { ...EMPTY.options.waitlist, release: "manual" as const, max: "20", each: "2", hours: "1", minutes: "30", phone: true };
  const one = C.toSite(event({ setup: { ...setup, tickets: [a, { ...pass, waitlist: true }] }, options: { ...EMPTY.options, waitlist } })).settings.waitlist!;
  assert.deepEqual([one.open, one.on, one.auto, one.minutes, one.most, one.each, one.phone], [true, ["b"], false, 90, 20, 2, true]);
  assert.equal(C.toSite(event({ options: { ...EMPTY.options, waitlist: { ...waitlist, event: true } } })).settings.waitlist!.on, null);
  assert.equal(BuiltEventSchema.shape.settings.safeParse({ waitlist: one }).success, true);
  const back = reopen(served(event({ setup: { ...setup, tickets: [a, { ...pass, waitlist: true }] }, options: { ...EMPTY.options, waitlist } })));
  assert.deepEqual([back.options.waitlist, back.setup.tickets.map((t) => t.waitlist)], [waitlist, [false, true]]);
});
