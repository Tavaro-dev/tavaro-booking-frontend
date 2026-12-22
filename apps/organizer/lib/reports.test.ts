import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft } from "../components/EventBuilder.tsx";
import { EMPTY } from "./draft.ts";
import * as G from "./guests.ts";
import * as R from "./reports.ts";
import * as S from "./sales.ts";
import { newAddon, newTicket } from "./tickets.ts";

const NOW = "2026-12-22T12:00";
const A = { ...newTicket("paid"), id: "a", name: "General", price: "1000", quantity: "100" };
const B = { ...newTicket("paid"), id: "b", name: "Couple", price: "1800", quantity: "50", admits: "2" };
const P = { ...newAddon(), id: "p", name: "Parking", price: "200", quantity: "15" };
const d: Draft = { ...EMPTY, title: "Show", startDate: "2027-01-31", setup: { ...EMPTY.setup, tickets: [A, B], addons: [P] }, pub: { ...EMPTY.pub, liveAt: "2026-12-01T10:00", sample: true } };
const gst = (mode: "add" | "include"): Draft => ({ ...d, options: { ...d.options, tax: { ...d.options.tax, on: true, mode }, offline: { ...d.options.offline, ways: { ...d.options.offline.ways, venue: { on: true, note: "" } } } } });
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
  assert.equal(foot("orders").at(-1), G.totals(d, NOW).sales);
  assert.equal(foot("channels", { ...d, pub: { ...d.pub, refunded: [code] } })[6], G.bookings(d, NOW)[0].total);
});
test("GST added on top is found again inside an offline price", () => {
  const x = gst("add");
  const row = G.bookings(x, NOW).find((r) => r.kind === "offline")!;
  const p = R.parts(x, row);
  assert.equal(p.total, row.total);
  assert.ok(Math.abs(p.base * 0.18 - p.gst) < 0.02 && p.gst > 0);
});
test("add-ons never sell out of stock, and never change who booked", () => {
  const plain = S.sampleOrders({ ...d, setup: { ...d.setup, addons: [] } }, NOW);
  const orders = S.sampleOrders(d, NOW);
  assert.deepEqual(orders.map((o) => o.lines), plain.map((o) => o.lines));
  const sold = orders.flatMap((o) => o.extras).reduce((n, x) => n + x.count, 0);
  assert.ok(sold > 0 && sold <= 15);
  assert.equal(foot("addons")[6], sold);
  assert.ok(S.sampleOrders({ ...d, setup: { ...d.setup, addons: [{ ...P, needs: "b" }] } }, NOW).every((o) => !o.extras.length || o.lines.some((l) => l.ticket === "b")));
});
test("tickets left add up, and arrivals count people", () => {
  for (const [, , all, held, sold, left] of R.report("places", d, NOW, R.ALL_TIME).rows.map((r) => r.map(Number))) assert.ok(left <= all - held - sold);
  const key = G.door(d, NOW).find((p) => p.people > 1)!.key;
  assert.equal(foot("arrivals", { ...d, guests: { ...d.guests, arrived: { [key]: { n: 1, at: NOW } } } })[3], 1);
});
test("dates count both ends", () => {
  assert.deepEqual(R.span({ days: "7", from: "", to: "" }, NOW), { from: "2026-12-16", to: "" });
  const day = G.bookings(d, NOW)[3].at.slice(0, 10);
  assert.ok(R.report("orders", d, NOW, { days: "custom", from: day, to: day }).rows.every((r) => String(r[1]).startsWith(day)));
  assert.ok(R.rangeProblem({ days: "custom", from: "2026-12-02", to: "2026-12-01" }));
});
test("every way of grouping gives the same total", () => {
  for (const group of ["when", "ticket", "city", "pay", "weekday"] as const) for (const days of ["", "7", "30", "90"] as const) {
    const { groups, total } = by(d, days, group);
    for (const m of ["people", "tickets", "sales"] as const) assert.equal(groups.reduce((n, g) => n + g[m], 0), total[m], `${group} ${days} ${m}`);
  }
  assert.equal(by(d, "", "when").total.sales, G.totals(d, NOW).sales);
  assert.equal(by(d, "", "ticket", "a").groups.length, 1);
  assert.equal(by(d, "30", "when").groups.length, 30);
  assert.equal(by(d, "", "city").before, null);
  assert.equal(R.change(150, 100), 50);
  assert.equal(R.change(5, 0), null);
});
test("downloads carry every column and no empty event breaks them", () => {
  const file = R.toFile(R.report("orders", d, NOW, R.ALL_TIME));
  assert.ok(file[0].includes("Email") && file[0].includes("Total, INR"));
  const none: Draft = { ...EMPTY, pub: { ...EMPTY.pub, sample: true } };
  for (const id of Object.keys(R.REPORTS) as R.Id[]) R.report(id, none, NOW, R.ALL_TIME);
  assert.equal(by(none, "", "when").groups.length, 1);
});
