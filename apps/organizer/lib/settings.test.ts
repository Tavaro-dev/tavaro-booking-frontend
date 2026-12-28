import assert from "node:assert/strict";
import { test } from "node:test";
import * as X from "./settings.ts";

const P = { ...X.newProfile(), id: "b", name: "Tavaro Live" };
const S = { ...X.DEFAULTS, profiles: [...X.DEFAULTS.profiles, P] };

test("web addresses and handles", () => {
  assert.equal(X.tidySite("tavaro.in"), "https://tavaro.in");
  assert.equal(X.tidySite("http://tavaro.in/live/"), "http://tavaro.in/live");
  for (const bad of ["javascript:alert(1)", "tavaro", "not a site", "https://a@b.com", "data:text/html,x"]) assert.equal(X.tidySite(bad), "", bad);
  for (const ok of ["@tavaro.in", "tavaro.in", "https://www.instagram.com/tavaro.in/?hl=en"]) assert.equal(X.tidyHandle(ok), "tavaro.in");
  assert.equal(X.tidyHandle("two words"), "");
});
test("profiles need their own name", () => {
  assert.deepEqual(X.checkProfile(P, S.profiles), {});
  assert.ok(X.checkProfile({ ...P, name: " TAVARO " }, S.profiles).name);
  assert.ok(X.checkProfile({ ...P, name: "T", website: "x", instagram: "a b", email: "a@" }, S.profiles).email);
});
test("stored settings fill in what nobody has set yet", () => {
  assert.deepEqual(X.settingsOf(null), X.DEFAULTS);
  const s = X.settingsOf({ tax: { on: true, rate: "5" }, profiles: [{ id: "b", name: "Tavaro Live" }], main: "b" });
  assert.deepEqual([s.tax.on, s.tax.rate, s.tax.mode, s.refunds, X.mainProfile(s).name, s.profiles[0].website], [true, "5", "add", X.REFUNDS, "Tavaro Live", ""]);
  assert.equal(X.mainProfile({ ...s, main: "gone" }).name, "Tavaro Live");
});
test("business details and refund days", () => {
  assert.deepEqual(X.checkOrg(X.DEFAULTS.org), {});
  assert.deepEqual(Object.keys(X.checkOrg({ name: "", email: "x", phone: "12345", address: "" })), ["name", "email", "phone"]);
  assert.deepEqual(X.checkOrg({ name: "Tavaro", email: "", phone: "+91 98765 43210", address: "" }), {});
  for (const n of ["0", "91", "", "1.5"]) assert.ok(X.checkRefunds({ ...X.REFUNDS, refundDays: n }));
  assert.equal(X.checkRefunds({ ...X.REFUNDS, refunds: "no", refundDays: "" }), "");
});
test("a new event starts with the settings, and keeps its template", () => {
  const d = X.newDraft({ ...S, main: "b", org: { ...S.org, email: "hi@example.com" }, refunds: { refunds: "no", refundDays: "7", review: "auto" } }, { title: "Comedy night" });
  assert.deepEqual([d.title, d.pub.organizer, d.pub.refunds, d.pub.review, d.options.confirm.replyTo], ["Comedy night", "Tavaro Live", "no", "auto", "hi@example.com"]);
});
test("a new event starts with the GST settings", () => {
  const tax = { ...X.DEFAULTS.tax, on: true, gstin: "27AAPFU0939F1ZV", name: "Tavaro" };
  assert.deepEqual(X.newDraft({ ...S, tax }).options.tax, tax);
});

test("an organizer's private details are checked and tidied", () => {
  const full = { ...P, person: " Asha ", phone: "+91 98490 12345", mail: "asha@example.com", gstin: "27 aapfu0939f1zv" };
  assert.deepEqual(X.checkProfile(full, S.profiles), {});
  assert.deepEqual([X.tidyProfile(full).person, X.tidyProfile(full).gstin], ["Asha", "27AAPFU0939F1ZV"]);
  assert.deepEqual(Object.keys(X.checkProfile({ ...full, phone: "123", mail: "a@", gstin: "27AAPFU0939F1ZO" }, S.profiles)), ["phone", "mail", "gstin"]);
});
test("events belong to the organizer they name, and the rest to Tavaro", () => {
  const [tavaro] = X.DEFAULTS.profiles;
  assert.deepEqual([X.runs(P, "tavaro live"), X.runs(tavaro, "Tavaro Live"), X.runs(tavaro), X.runs(P)], [true, false, true, false]);
});
