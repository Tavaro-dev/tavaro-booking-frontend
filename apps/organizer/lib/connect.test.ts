import assert from "node:assert/strict";
import { test } from "node:test";
import { BuiltEventSchema, FormSchema } from "@tavaro/core/offer";
import type { Draft } from "../components/EventBuilder.tsx";
import * as C from "./connect.ts";
import { EMPTY } from "./draft.ts";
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
