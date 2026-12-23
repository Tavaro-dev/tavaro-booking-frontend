import { test } from "node:test";
import assert from "node:assert/strict";
import { priceCart } from "../src/offer.ts";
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
