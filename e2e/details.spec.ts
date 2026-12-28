import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { signIn, STAFF } from "./sign-in";

/* Everything a guest gave us can be seen by the team. `lab-full…` has a booking with every detail, and someone who never paid: see world.ts. */
const GIVEN = ["9988776655", "nisha@example.com", "12 Lake Road, Hyderabad, Telangana 500032", "2 General", "1 at ₹200", "FRIENDS, on 2 tickets", "TV-NISH", "pay_NISH", "Vegetarian", "No nuts please", "1 of 2", "Let in by Gopal Gate"];
const csv = async (page: Page) => {
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download" }).click()]);
  return { name: file.suggestedFilename(), text: await readFile(await file.path(), "utf8") };
};

test("a booking opens from its Details sign, with all of it in view", async ({ page }) => {
  await signIn(page, "full-open");
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`${STAFF}/bookings`);
  const row = page.getByRole("row", { name: /Nisha Menon/ });
  await expect(row).toContainText("2 people, 1 add-on, 2 answers");
  await row.getByText("Details").click();
  const slip = page.getByRole("dialog", { name: "Nisha Menon" });
  for (const text of GIVEN) await expect(slip.getByText(text).first()).toBeInViewport(); // without scrolling
});

test("Everything lists all of it without opening anything", async ({ page }) => {
  await signIn(page, "full-list");
  await page.goto(`${STAFF}/bookings`);
  await page.getByRole("button", { name: "Everything" }).click();
  const card = page.getByRole("listitem").filter({ hasText: "Nisha Menon" });
  for (const text of GIVEN) await expect(card.getByText(text).first()).toBeVisible();
  await page.reload(); // it is in the web address
  await expect(card).toBeVisible();
  await card.getByRole("button", { name: "Nisha Menon" }).click();
  await expect(page.getByRole("dialog", { name: "Nisha Menon" }).getByRole("button", { name: "Send tickets again" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Short list" }).click();
  await expect(page.getByRole("row", { name: /Nisha Menon/ })).toBeVisible();
});

test("someone who never paid has a tab of their own, and can be reminded", async ({ page }) => {
  await signIn(page, "full-left");
  await page.goto(`${STAFF}/bookings`);
  await expect(page.getByRole("row", { name: /Asha Rao/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Left Lata/ })).toHaveCount(0); // not a booking
  await page.getByRole("button", { name: /^Didn't pay/ }).click();
  await page.getByRole("row", { name: /Left Lata/ }).click();
  const slip = page.getByRole("dialog", { name: "Left Lata" });
  await expect(slip.getByText("4 Hill Street, Hyderabad, 500001")).toBeVisible();
  const link = decodeURIComponent((await slip.getByRole("link", { name: "WhatsApp" }).getAttribute("href"))!);
  expect(link).toContain("wa.me/919876543210");
  expect(link).toContain("/events/lab-full-left-show");
  for (const name of ["Cancel booking", "Send tickets again", "Send refund"]) await expect(slip.getByRole("button", { name })).toHaveCount(0);
  await page.keyboard.press("Escape");
  const { text } = await csv(page);
  expect(text).toContain('"Started at"');
  expect(text).toContain("Left Lata");
  expect(text).not.toContain("Asha Rao");
});

test("the download has the answers, offers, payment numbers and arrival times", async ({ page }) => {
  await signIn(page, "full-file");
  await page.goto(`${STAFF}/bookings`);
  const { text } = await csv(page);
  for (const x of ["Razorpay payment", "pay_NISH", "FRIENDS", "Meal: Vegetarian; Meal: No nuts please", "Came in at", "12 Lake Road"]) expect(text).toContain(x);
  expect(text).not.toContain("Left Lata");
});

test("the waitlist can be downloaded", async ({ page }) => {
  await signIn(page, "full-wait");
  await page.goto(`${STAFF}/events/lab-full-wait-show?tab=waitlist`);
  const { name, text } = await csv(page);
  expect(name).toBe("lantern-walk-waitlist.csv");
  expect(text).toContain('"Waiting Wanda","wanda@example.com"');
});

test("downloads switched off by an admin are off everywhere", async ({ page }) => {
  await signIn(page, "blocked-files");
  for (const at of ["reports/export?what=refunds", "reports/export?what=days", "bookings/export", "customers/export", "events/lab-blocked-files-show/waitlist/export"]) {
    expect((await page.request.get(`${STAFF}/${at}`)).status(), at).toBe(403);
  }
  for (const at of ["reports", "finance", "events/lab-blocked-files-show?tab=waitlist"]) {
    await page.goto(`${STAFF}/${at}`);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.getByRole("link", { name: /^Download/ }), at).toHaveCount(0);
  }
});

for (const [name, width] of [["a phone", 390], ["a tablet", 820]] as const) {
  test(`all of it fits on ${name}`, async ({ page }) => {
    await signIn(page, `full-w${width}`);
    await page.setViewportSize({ width, height: 844 });
    const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    await page.goto(`${STAFF}/bookings`);
    await page.getByText("Details", { exact: true }).last().scrollIntoViewIfNeeded();
    expect(await fits()).toBe(true);
    await page.goto(`${STAFF}/bookings?view=full`);
    await expect(page.getByText("No nuts please")).toBeVisible();
    expect(await fits()).toBe(true);
    await page.getByRole("button", { name: "Nisha Menon" }).click();
    const slip = page.getByRole("dialog", { name: "Nisha Menon" });
    await slip.getByText("Let in by Gopal Gate").scrollIntoViewIfNeeded();
    expect(await slip.evaluate((x) => x.scrollWidth <= x.clientWidth)).toBe(true);
  });
}
