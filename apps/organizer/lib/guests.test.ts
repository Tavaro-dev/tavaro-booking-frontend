import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "../components/EventBuilder.tsx";
import { EMPTY } from "./draft.ts";
import * as G from "./guests.ts";
import { EMPTY_OFFLINE } from "./tax.ts";
import { newTicket } from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const A = { ...newTicket("paid"), id: "a", name: "General", price: "1000", quantity: "10" };
const B = { ...newTicket("paid"), id: "b", name: "Couple", price: "1800", quantity: "10", admits: "2" };
const event = (part: Partial<Draft> = {}, sample = false): Draft => ({ ...EMPTY, title: "Show", place: "Hall", startDate: "2027-01-31", setup: { ...EMPTY.setup, tickets: [A, B] }, pub: { ...EMPTY.pub, liveAt: "2026-12-01T10:00", sample }, ...part });
const form = (part: Partial<G.AddForm> = {}): G.AddForm => ({ ...G.EMPTY_ADD, name: "Test Guest", counts: { a: "2" }, ...part });
const add = (d: Draft, f: G.AddForm): Draft => ({ ...d, guests: { ...d.guests, added: [...d.guests.added, G.toAdded(f, d, NOW)] } });
const list = (guests: G.Listed[] = [], limit = ""): G.GuestList => ({ id: "l", name: "Press", limit, guests });

test("adding someone uses up tickets, and cancelling gives them back", () => {
  const d = add(event(), form());
  assert.equal(G.leftOf(d, NOW).a, 8);
  assert.equal(G.totals(d, NOW).direct, 2000);
  assert.equal(G.totals(d, NOW).sales, 0);
  const gone = { ...d, pub: { ...d.pub, refunded: ["TV-7001"] } };
  assert.equal(G.leftOf(gone, NOW).a, 10);
  assert.equal(G.door(gone, NOW).length, 0);
  assert.equal(add(gone, form()).guests.added[1].code, "TV-7002");
});
test("what stops someone being added", () => {
  const d = event();
  const bad = (f: Partial<G.AddForm>, x = d) => G.checkAdd(form(f), x, NOW);
  assert.deepEqual(bad({}), {});
  assert.deepEqual(Object.keys(bad({ name: "", email: "x", phone: "12", counts: {} })), ["name", "email", "phone", "tickets"]);
  assert.match(bad({ counts: { a: "11" } }).tickets!, /Only 10/);
  assert.match(bad({ counts: { a: "1.5" } }).tickets!, /whole number/);
  assert.match(bad({ prices: { a: "" } }).tickets!, /price/);
  assert.deepEqual(bad({ prices: { a: "" }, pay: "free" }), {});
  assert.match(bad({ prices: { a: "100000" } }).tickets!, /2 lakh/);
  assert.deepEqual(bad({ prices: { a: "100000" }, pay: "upi" }), {});
  assert.match(bad({ counts: { a: "5", b: "3" } }, event({ setup: { ...d.setup, capacity: "10" } })).tickets!, /Only 10 places/);
});
test("guest lists come to the door but never use up tickets", () => {
  const d = event({ guests: { ...EMPTY.guests, lists: [list([{ id: "g", name: "Asha", email: "", plus: 2 }])] } });
  assert.equal(G.leftOf(d, NOW).a, 10);
  assert.equal(G.totals(d, NOW).people, 0);
  assert.equal(G.door(d, NOW)[0].people, 3);
});
test("pasting guests", () => {
  const { guests, skipped } = G.readGuests("Asha Rao, asha@example.com, 2\n\nRavi\travi@example.com\n+1; Meera\nasha rao, ASHA@example.com\nbad@\nZed, zed@\nBig, 99", list());
  assert.deepEqual(guests.map(({ name, email, plus }) => [name, email, plus]), [["Asha Rao", "asha@example.com", 2], ["Ravi", "ravi@example.com", 0], ["Meera", "", 1]]);
  assert.deepEqual(skipped, ["Line 5: already on the list", "Line 6: no name", "Line 7: the email isn't complete", "Line 8: more than 20 extra people"]);
  assert.deepEqual(G.readGuests("A, 2\nB", list([], "3")).skipped, ["Line 2: the list is full"]);
});
test("list names and limits", () => {
  const l = list([{ id: "g", name: "Asha", email: "", plus: 2 }]);
  assert.match(G.checkList("press", "", [l]), /already/);
  assert.equal(G.checkList("Press", "3", [l], "l"), "");
  assert.match(G.checkList("Press", "2", [l], "l"), /more people/);
  assert.match(G.checkList("New", "0", [l]), /1 or more/);
});
test("check-in lets in part of a group and never too many", () => {
  let d = add(event(), form({ counts: { b: "2" } }));
  const go = (n: number) => { d = { ...d, guests: { ...d.guests, arrived: G.letIn(d.guests.arrived, G.door(d, NOW), n, NOW) } }; return G.door(d, NOW)[0].arrived; };
  assert.equal(G.door(d, NOW)[0].people, 4);
  assert.equal(go(1), 1);
  assert.equal(go(Infinity), 4);
  assert.equal(go(1), 4);
});
test("guests who pay ahead reach the door only once they have paid", () => {
  const ways = { ...EMPTY_OFFLINE.ways, cheque: { on: true, note: "" } };
  const d = event({ options: { ...EMPTY.options, offline: { ...EMPTY_OFFLINE, ways } } }, true);
  const row = G.bookings(d, NOW).find((r) => r.status === "unpaid")!;
  const at = (x: Draft) => G.door(x, NOW).some((p) => p.code === row.code);
  assert.ok(!at(d));
  assert.ok(at({ ...d, options: { ...d.options, offline: { ...d.options.offline, paid: { [row.code]: NOW } } } }));
});
test("finding bookings", () => {
  const d = event({ setup: { ...EMPTY.setup, tickets: [{ ...A, quantity: "300" }] } }, true);
  const rows = G.bookings(d, NOW);
  const get = (f: Partial<G.Look>) => G.findRows(rows, { q: "", type: "all", days: "", sort: "new", ...f }, NOW);
  assert.equal(get({}).length, rows.length);
  assert.ok(get({ days: "7" }).every((r) => r.at >= "2026-12-16T00:00") && get({ days: "7" }).length > 0);
  assert.deepEqual(get({ q: rows[3].code.toLowerCase() }).map((r) => r.code), [rows[3].code]);
  assert.equal(get({ sort: "most" })[0].total, Math.max(...rows.map((r) => r.total)));
  const fixed = G.bookings({ ...d, guests: { ...d.guests, edits: { [rows[0].code]: { name: "New Name", email: "new@example.com" } } } }, NOW);
  assert.equal(fixed.find((r) => r.code === rows[0].code)!.name, "New Name");
});
test("emails: when they go, who gets them and what they say", () => {
  const d = add(add(event(), form({ email: "a@example.com" })), form({ email: "A@example.com", counts: { b: "1" } }));
  const m: G.Mail = { ...G.newMail(), subject: "Hi", body: "Hi {name}, {event} at {place} {other}", days: "2", made: NOW };
  assert.equal(G.sendAt(m, d), "2027-01-29T18:00");
  assert.equal(G.mailState(m, d, NOW), "scheduled");
  assert.equal(G.mailState(m, d, "2027-01-30T00:00"), "sent");
  assert.equal(G.mailState({ ...m, made: "2027-01-30T00:00" }, d, "2027-01-30T01:00"), "missed");
  assert.equal(G.recipients(m, d, NOW).to.length, 1);
  assert.equal(G.recipients({ ...m, who: "tickets", to: ["zzz"] }, d, NOW).to.length, 0);
  assert.equal(G.fill(m.body, d, "Asha Rao"), "Hi Asha, Show at Hall {other}");
  assert.deepEqual(G.checkMail(m, d, NOW), {});
  assert.deepEqual(Object.keys(G.checkMail({ ...m, subject: "", body: " ", who: "tickets", days: "90" }, d, NOW)), ["subject", "body", "to", "when"]);
});
