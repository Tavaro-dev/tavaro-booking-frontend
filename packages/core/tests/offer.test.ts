import { test } from "node:test";
import assert from "node:assert/strict";
import { asked, priceCart, saleState, SettingsSchema, type Promo, type Question } from "../src/offer.ts";
import type { TicketRules } from "../src/offer.ts";

const rules = (more: Partial<TicketRules> = {}): TicketRules => ({
  key: "ga", from: "", to: "", donation: false, hidden: false, min: 1, max: 10, fee: false, gst: false, showEnd: false, section: "", places: null, note: "", ...more,
});

test("the best single promo, add-on and donation set the guest total", () => {
  const sums = priceCart(
    [{ id: "t1", price: 15000, count: 1, rules: rules() }],
    [{ id: "park", count: 1 }, { id: "give", count: 1, amount: 15000 }],
    {
      addons: [{ id: "park", name: "Parking", description: "", note: "", price: 5000, quantity: 20, min: 1, max: 2, needs: "", from: "", to: "" }],
      donations: [{ id: "give", name: "Support", description: "", amount: 10000, fixed: false, from: "", to: "" }],
      promos: [{ id: "early", kind: "standard", name: "", unit: "percent", off: 10, minTickets: 1, get: 1, pay: 1, limit: null, reveal: false, on: null, from: "", to: "" }],
    },
    "",
    "2026-12-23T12:00",
  );
  assert.equal(sums.discount, 1500);
  assert.equal(sums.total, 15000 - 1500 + 5000 + 15000);
});

test("a free ticket with no extras costs nothing", () => {
  const sums = priceCart(
    [{ id: "t1", price: 0, count: 2, rules: rules() }],
    [],
    { addons: [], donations: [], promos: [] },
    "",
    "2026-12-23T12:00",
  );
  assert.equal(sums.total, 0);
});

test("I pay leaves the ticket at 800, guests pay 800 plus the Razorpay fee", () => {
  const ticket = { id: "t1", price: 80_000, count: 1, rules: rules() };
  const empty = { addons: [], donations: [], promos: [] };
  const mine = priceCart([{ ...ticket, rules: rules({ fee: false }) }], [], empty, "", "2026-12-23T12:00");
  const guest = priceCart([{ ...ticket, rules: rules({ fee: true }) }], [], empty, "", "2026-12-23T12:00");
  assert.equal(mine.total, 80_000);
  assert.equal(mine.fee, 0);
  assert.equal(guest.fee, 1888);
  assert.equal(guest.total, 81_888);
});

test("GST is added separately, and a ticket can turn it off", () => {
  const empty = { addons: [], donations: [], promos: [], gstRate: 18, gstMode: "add" as const, gstExempt: false };
  const on = priceCart([{ id: "t1", price: 80_000, count: 1, admits: 1, rules: rules({ gst: true }) }], [], empty, "", "2026-12-23T12:00");
  const off = priceCart([{ id: "t1", price: 80_000, count: 1, admits: 1, rules: rules({ gst: false }) }], [], empty, "", "2026-12-23T12:00");
  assert.equal(on.gst, 14_400);
  assert.equal(on.total, 94_400);
  assert.equal(off.gst, 0);
  assert.equal(off.total, 80_000);
  const small = priceCart([{ id: "t1", price: 1000, count: 1, admits: 1, rules: rules({ gst: true, fee: true }) }], [], empty, "", "2026-12-23T12:00");
  assert.equal(small.gst, 180);
  assert.equal(small.fee, 28);
  assert.equal(small.total, 1208);
});

const promo = (more: Partial<Promo> = {}): Promo => ({ id: "p", kind: "standard", name: "", unit: "percent", off: 50, minTickets: 1, get: 1, pay: 1, limit: null, reveal: false, on: null, from: "", to: "", ...more });
const NOW = "2026-12-23T12:00";
const total = (count: number, p: Promo, code = "") => priceCart([{ id: "t1", price: 50_000, count, rules: rules() }], [], { addons: [], donations: [], promos: [p] }, code, NOW).total;

// The same sums as "discounts" in booking-backend's test/store-checkout.e2e-spec.ts: what the page shows is what is charged.
test("a limited discount stops where booking-backend stops it", () => {
  assert.equal(total(2, promo({ limit: 3 })), 50_000);
  assert.equal(total(2, promo({ limit: 1 })), 75_000);
  assert.equal(total(1, promo({ limit: 1 })), 25_000);
  const two = priceCart(["a", "b"].map((id) => ({ id, price: 100, count: 1, rules: rules() })), [], { addons: [], donations: [], promos: [promo({ limit: 1 })] }, "", NOW);
  assert.deepEqual(two.lines.map((l) => l.discount), [50, 0]);
});

test("group, buy-more-pay-less, code and timed discounts", () => {
  const group = promo({ kind: "quantity", off: 20, minTickets: 3 });
  assert.deepEqual([total(2, group), total(3, group)], [100_000, 140_000]);
  assert.equal(total(4, promo({ kind: "bxgy", get: 4, pay: 3 })), 150_000);
  const code = promo({ kind: "code", name: "VIP", unit: "amount", off: 10_000 });
  assert.deepEqual([total(1, code), total(1, code, "vip")], [50_000, 40_000]);
  assert.equal(total(1, promo({ to: "2026-12-23T11:59" })), 50_000);
  assert.deepEqual(["2026-12-24T00:00", ""].map((from) => saleState({ from, to: "" }, NOW)), ["later", "live"]);
});

test("questions are asked once or for each ticket", () => {
  const q = (more: Partial<Question>): Question => ({ id: "q", text: "Q", kind: "short", choices: [], required: true, when: "before", to: null, ...more });
  const ask = (one: Question, each = false) => asked({ questions: [one], each }, [{ key: "ga", count: 2 }, { key: "vip", count: 1 }], "before");
  assert.deepEqual([ask(q({})).length, ask(q({}), true).length, ask(q({ to: ["vip"] }), true).length, ask(q({ when: "after" })).length], [1, 3, 1, 0]);
});

test("the fee is the one booking-backend sends, or Razorpay's usual one", () => {
  const cart = (fee?: { percent: number; gst: number }) => priceCart([{ id: "t1", price: 50_000, count: 1, rules: rules({ fee: true }) }], [], { addons: [], donations: [], promos: [], fee }, "", "2026-12-23T12:00").fee;
  assert.deepEqual([cart(), cart({ percent: 5, gst: 18 }), cart({ percent: 0, gst: 18 })], [1_180, 2_950, 0]);
});
