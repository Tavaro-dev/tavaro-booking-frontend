import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { priceCart } from "../src/offer.ts";

// booking-backend runs the same cases against its own priceCart, so the page and the server can't drift apart unnoticed.
const { now, cases } = JSON.parse(readFileSync(new URL("./price-cases.json", import.meta.url), "utf8"));

for (const c of cases) test(`price: ${c.name}`, () => assert.deepEqual(priceCart(c.tickets, c.chosen, c.settings, c.code, now, c.left), c.sums));
