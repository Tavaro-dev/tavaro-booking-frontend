import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "../components/EventBuilder.tsx";
import { EMPTY } from "./draft.ts";
import * as G from "./guests.ts";
import * as R from "./reports.ts";
import { newAddon, newTicket } from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const A = { ...newTicket("paid"), id: "a", name: "General", price: "1000", quantity: "100" };
const B = { ...newTicket("paid"), id: "b", name: "Couple", price: "1800", quantity: "50", admits: "2" };
const P = { ...newAddon(), id: "p", name: "Parking", price: "200", quantity: "15" };
const added = { code: "TV-7001", at: NOW, name: "Asha", email: "asha@example.com", phone: "999", pay: "upi" as const, lines: [{ ticket: "a", name: "General", count: 2, admits: 1, price: 1000 }] };
const d: Draft = { ...EMPTY, title: "Show", startDate: "2027-01-31", setup: { ...EMPTY.setup, tickets: [A, B], addons: [P] }, pub: { ...EMPTY.pub, liveAt: "2026-12-01T10:00", sample: false }, guests: { ...EMPTY.guests, added: [added] } };
const gst = (mode: "add" | "include"): Draft => ({ ...d, options: { ...d.options, tax: { ...d.options.tax, on: true, mode } } });
const foot = (id: R.Id, x = d, range = R.ALL_TIME) => R.report(id, x, NOW, range).foot!;
const by = (x: Draft, days: R.Range["days"], group: R.By, ticket = "") => R.analyse(G.bookings(x, NOW), NOW, { days, from: "", to: "" }, group, ticket);

test("every sales report comes to the same total, with refunds left out", () => {
  const code = G.bookings(d, NOW)[0].code;
  for (const x of [d, gst("add"), gst("include"), { ...d, pub: { ...d.pub, refunded: [code] } }]) {
    const total = foot("orders", x).at(-1);
    assert.equal(foot("tickets", x).at(-1), total);
    assert.equal(foot("channels", x)[4], total);
    const [base, extras, tax] = foot("orders", x).slice(-4).map(Number);
    assert.ok(Math.abs(base + extras + tax - Number(total)) < 0.02);
  }
  assert.equal(foot("orders").at(-1), 2000);
});
test("hand-added prices stay as typed", () => {
  const row = G.bookings(d, NOW)[0];
  const p = R.parts(d, row);
  assert.equal(p.total, row.total);
  assert.equal(p.gst, 0);
});
test("add-ons stay empty without real add-on sales", () => {
  assert.equal(G.bookings(d, NOW).flatMap((r) => r.extras).length, 0);
});
test("tickets left add up, and arrivals count people", () => {
  for (const [, , all, held, sold, left] of R.report("places", d, NOW, R.ALL_TIME).rows.map((r) => r.map(Number))) assert.ok(left <= all - held - sold);
  const key = G.door(d, NOW).find((p) => p.people > 1)!.key;
  assert.equal(foot("arrivals", { ...d, guests: { ...d.guests, arrived: { [key]: { n: 1, at: NOW } } } })[3], 1);
});
test("dates count both ends", () => {
  assert.deepEqual(R.span({ days: "7", from: "", to: "" }, NOW), { from: "2026-12-16", to: "" });
  const day = G.bookings(d, NOW)[0].at.slice(0, 10);
  assert.ok(R.report("orders", d, NOW, { days: "custom", from: day, to: day }).rows.every((r) => String(r[1]).startsWith(day)));
  assert.ok(R.rangeProblem({ days: "custom", from: "2026-12-02", to: "2026-12-01" }));
});
test("every way of grouping gives the same total", () => {
  for (const group of ["when", "ticket", "city", "pay", "weekday"] as const) for (const days of ["", "7", "30", "90"] as const) {
    const { groups, total } = by(d, days, group);
    for (const m of ["people", "tickets", "sales"] as const) assert.equal(groups.reduce((n, g) => n + g[m], 0), total[m], `${group} ${days} ${m}`);
  }
  assert.equal(by(d, "", "when").total.sales, 2000);
  assert.equal(by(d, "", "ticket", "a").groups.length, 1);
  assert.equal(by(d, "30", "when").groups.length, 30);
  assert.equal(by(d, "", "city").before, null);
  assert.equal(R.change(150, 100), 50);
  assert.equal(R.change(5, 0), null);
});
test("downloads carry every column and no empty event breaks them", () => {
  const file = R.toFile(R.report("orders", d, NOW, R.ALL_TIME));
  assert.ok(file[0].includes("Email") && file[0].includes("Total, INR"));
  const none: Draft = { ...EMPTY, pub: { ...EMPTY.pub, sample: false } };
  for (const id of Object.keys(R.REPORTS) as R.Id[]) R.report(id, none, NOW, R.ALL_TIME);
  assert.equal(by(none, "", "when").groups.length, 1);
});
