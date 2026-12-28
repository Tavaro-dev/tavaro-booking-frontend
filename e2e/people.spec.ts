import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { agree, signIn, STAFF } from "./sign-in";

/* Knowing the customers: filters, labels, news and offers, insights and the download. `lab-full...` has Nisha, with every detail: see world.ts. */
const person = (page: Page, name: string) => page.getByRole("region", { name: "Customers", exact: true }).getByRole("listitem").filter({ hasText: name });
const csv = async (page: Page) => {
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download" }).click()]);
  return readFile(await file.path(), "utf8");
};

test("customers are narrowed down, and the download follows", async ({ page }) => {
  await signIn(page, "full-narrow");
  await page.goto(`${STAFF}/customers`);
  await expect(person(page, "Ravi Kumar")).toContainText("Missed 1 of 1");
  await page.getByText("Filters", { exact: true }).click();
  await page.getByLabel("Habit").selectOption("Used an offer or code");
  await page.getByLabel("Spent at least").fill("1000");
  await page.getByRole("button", { name: "Show", exact: true }).click();
  await expect(person(page, "Ravi Kumar")).toHaveCount(0);
  await expect(person(page, "Nisha Menon")).toContainText("Wants offers");
  await expect(page).toHaveURL(/min=1000.*habit=offer/);
  await page.reload();
  await expect(page.getByText("Filters (2)")).toBeVisible();
  const file = await csv(page);
  for (const x of ["12 Lake Road", "500032", "FRIENDS", "Lantern Walk", '"Wants news and offers"', '"Yes"']) expect(file).toContain(x);
  expect(file).not.toContain("Ravi Kumar");
  await page.getByRole("button", { name: "Remove filter: Used an offer or code" }).click();
  await expect(person(page, "Ravi Kumar")).toBeVisible();
  await page.getByRole("button", { name: "Clear all" }).click();
  await expect(person(page, "Asha Rao")).toBeVisible();
});

test("a filter nobody fits can be cleared, and a wrong one in the address is left out", async ({ page }) => {
  await signIn(page, "full-none");
  await page.goto(`${STAFF}/customers?min=900000`);
  await expect(page.getByRole("heading", { name: "No customer matches that" })).toBeVisible();
  await page.getByRole("button", { name: "Show all customers" }).click();
  await expect(person(page, "Asha Rao")).toBeVisible();
  await page.goto(`${STAFF}/customers?min=abc&from=2026-99-99&habit=nonsense`);
  await expect(person(page, "Asha Rao")).toBeVisible();
  await page.goto(`${STAFF}/customers?city=hyderabad`); // typed another way: the same city, once in the list
  await expect(page.locator("select[name=city] option")).toHaveText(["Any city", "Hyderabad"]);
});

test("the team labels a customer, and finds them by it", async ({ page }) => {
  await signIn(page, "full-label");
  await page.goto(`${STAFF}/customers`);
  await page.getByRole("link", { name: "Asha Rao" }).click();
  await page.getByRole("checkbox", { name: "VIP" }).check();
  await page.getByLabel("New label").fill("Front row fan");
  await page.getByRole("button", { name: "Save labels" }).click();
  await expect(page.getByText("Labels saved.")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Front row fan" })).toBeChecked();
  await page.goto(`${STAFF}/customers?label=${encodeURIComponent("Front row fan")}`);
  await expect(person(page, "Asha Rao")).toContainText("VIP");
  await expect(person(page, "Ravi Kumar")).toHaveCount(0);
  await page.getByRole("link", { name: "Asha Rao" }).click();
  await page.getByLabel("New label").fill("x".repeat(31));
  await page.getByRole("button", { name: "Save labels" }).click();
  await expect(page.getByText("Keep each label to 30 letters.")).toBeVisible();
});

test("a customer who asks to stop gets no more news and offers", async ({ page }) => {
  await signIn(page, "full-stop");
  await page.goto(`${STAFF}/customers`);
  await page.getByRole("link", { name: "Asha Rao" }).click();
  await expect(page.getByText(/haven't been asked yet/)).toBeVisible();
  await expect(page.getByRole("button", { name: "They asked to stop" })).toHaveCount(0);
  await page.goto(`${STAFF}/customers?habit=news`);
  await page.getByRole("link", { name: "Nisha Menon" }).click();
  await expect(page.getByText("Used an offer on 1 booking: FRIENDS")).toBeVisible();
  await page.getByRole("button", { name: "They asked to stop" }).click();
  await agree(page, "Stop");
  await expect(page.getByText(/don't want news and offers/)).toBeVisible();
  await page.goto(`${STAFF}/customers?habit=news`);
  await expect(page.getByRole("heading", { name: "No customer matches that" })).toBeVisible();
});

test("insights lead to the people behind them", async ({ page }) => {
  await signIn(page, "full-insights");
  await page.goto(`${STAFF}/customers`);
  await page.getByRole("link", { name: "Insights" }).click();
  await expect(page.getByText("2 of 6 customers")).toBeVisible();
  for (const name of ["Events that bring people back", "Where they live", "Offers that work", "New and returning each month"]) await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.getByRole("link", { name: "Hyderabad" }).click();
  await expect(page.getByRole("button", { name: "Remove filter: From Hyderabad" })).toBeVisible();
  await expect(person(page, "Asha Rao")).toBeVisible();
});

for (const ticked of [true, false]) {
  test(`a guest ${ticked ? "asks for" : "is not signed up to"} news and offers when booking`, async ({ page }) => {
    await page.goto("http://localhost:3101/");
    await page.getByRole("link", { name: "Book · from ₹500" }).click();
    await page.getByRole("button", { name: "Add General", exact: true }).click();
    await page.getByRole("button", { name: /^Add to cart/ }).click();
    await page.getByRole("button", { name: /details|continue|checkout/i }).click();
    for (const [label, value] of [["Full name", "Asha Rao"], ["Email", "asha@example.com"], ["Phone", "9876543210"], ["Billing address", "1 Lake Road"], ["City", "Hyderabad"], ["State", "Telangana"], ["PIN code", "500001"]]) await page.getByLabel(label).fill(value);
    const box = page.getByLabel(/news and offers/);
    await expect(box).not.toBeChecked(); // never on its own
    if (ticked) {
      await box.check();
      await page.reload(); // kept with the rest of what they typed
      await page.getByRole("button", { name: /^Add to cart/ }).click();
      await page.getByRole("button", { name: /details|continue|checkout/i }).click();
      await expect(box).toBeChecked();
    }
    await page.getByRole("button", { name: /pay/i }).click();
    await page.waitForURL(/\/orders\//);
    await page.getByRole("button", { name: /pay/i }).click();
    await expect(page.getByText(ticked ? "TV-NEWS" : "TV-9001").first()).toBeVisible(); // what the booking system was told: see backend.ts
  });
}

for (const [name, width] of [["a phone", 390], ["a tablet", 820]] as const) {
  test(`the customers pages fit on ${name}`, async ({ page }) => {
    await signIn(page, `full-c${width}`);
    await page.setViewportSize({ width, height: 844 });
    const fits = async (at: string) => expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), at).toBe(true);
    await page.goto(`${STAFF}/customers?habit=offer`);
    await page.getByText("Filters (1)").click();
    await fits("list");
    await page.getByRole("link", { name: "Nisha Menon" }).click();
    await expect(page.getByRole("button", { name: "Save labels" })).toBeVisible();
    await fits("customer");
    await page.goto(`${STAFF}/customers/insights`);
    await expect(page.getByRole("heading", { name: "Where they live" })).toBeVisible();
    await fits("insights");
  });
}
