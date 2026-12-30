import assert from "node:assert/strict";
import { test } from "node:test";
import { paidByText, paidDirect, paise, phoneSums, whatsapp, type Line, timeLeft, sameGuest } from "./phone.ts";

const line = (count: number, price: number, rules = {}): Line => ({ count, price, type: { id: `t${price}`, name: "Adult", description: "", price: 99900, admits: 1, quantity: null, sold: 0, revenue: 0, rules: { key: "a", gst: true, fee: false, donation: false, ...rules } } as unknown as Line["type"] });
const gst = (gstMode: "add" | "include", gstRate = 18) => ({ gstMode, gstRate, gstExempt: false });

test("the total uses the agreed price, for every ticket type", () => {
  assert.equal(phoneSums([line(2, 50000), line(1, 20000)], gst("add", 0)).total, 120000);
});
test("GST is added on top only when the event adds it", () => {
  assert.equal(phoneSums([line(1, 100000)], gst("add")).total, 118000);
  assert.equal(phoneSums([line(1, 100000)], gst("include")).total, 100000);
});
test("prices as people type them", () => {
  assert.deepEqual(["800", "12.50", "0", "0.5", "", "-5", "1,000", "abc"].map(paise), [80000, 1250, 0, null, null, null, null, null]);
});
test("a guest is known by their phone or email, however it is typed", () => {
  const list = [{ phone: "+91 98765 43210", email: "Asha@Example.com" }, { phone: "", email: "" }, { phone: "90000 00001", email: "ravi@example.com" }];
  const who = (phone: string, email: string) => sameGuest(list, phone, email).map((x) => list.indexOf(x));
  assert.deepEqual([who("9876543210", ""), who("098765-43210", "new@example.com"), who("", " asha@example.com ")], [[0], [0], [0]]);
  assert.deepEqual([who("", ""), who("98765", "asha@"), who("9111111111", "new@example.com")], [[], [], []]);
  assert.deepEqual(who("9876543210", "ravi@example.com"), [0, 2]);
});
test("WhatsApp gets the number with its country", () => {
  for (const n of ["98765 43210", "+91 98765-43210", "098765 43210"]) assert.ok(whatsapp(n, "Hi & bye").startsWith("https://wa.me/919876543210?text=Hi%20%26%20bye"), n);
  assert.ok(whatsapp("+1 415 555 0100", "x").startsWith("https://wa.me/14155550100?"));
});
test("how it was paid", () => {
  assert.deepEqual(["online", "cash", "upi", "bank", "cheque", "offline", ""].map(paidByText), ["Online, with Razorpay", "Cash", "UPI", "Bank transfer", "Cheque", "To you directly", ""]);
  assert.deepEqual(["online", "cash", "offline", ""].map(paidDirect), [false, true, true, false]);
});

test("the time left to pay is rounded down, and marked when it is short", () => {
  const now = Date.parse("2026-12-25T10:00:00Z");
  const left = (minutes: number) => timeLeft(new Date(now + minutes * 60_000).toISOString(), now);
  assert.deepEqual(left(1), { text: "1 minute left", soon: true });
  assert.deepEqual(left(29), { text: "29 minutes left", soon: true });
  assert.deepEqual(left(119), { text: "119 minutes left", soon: false });
  assert.deepEqual(left(120), { text: "2 hours left", soon: false });
  assert.deepEqual(left(12 * 60 + 59), { text: "12 hours left", soon: false });
  assert.deepEqual(left(3 * 1440 - 1), { text: "2 days left", soon: false });
  assert.deepEqual(left(-5), { text: "0 minutes left", soon: true });
});
