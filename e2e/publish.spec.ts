import { expect, test } from "@playwright/test";
import { GUEST, STAFF } from "./sign-in";
import { write } from "./write-event";

/* A new account each time: see world.ts. */

test("an event is written, published, and on sale for guests", async ({ page }) => {
  const go = await write(page, "publish");
  await go.click();
  await go.click();
  await page.getByRole("button", { name: "Publish now" }).click();
  const sure = page.getByRole("dialog", { name: "Publish this event?" });
  await expect(sure).toContainText("River Lights");
  await sure.getByRole("button", { name: "Publish now" }).click();
  const done = page.getByRole("dialog", { name: "Successfully created" });
  await done.getByRole("link", { name: "Open event" }).click();
  await page.waitForURL(/\/events\/lab-/);
  await expect(page.getByRole("heading", { name: "River Lights" }).first()).toBeVisible();

  const id = /\/events\/([^/?]+)/.exec(page.url())![1];
  await page.goto(`${GUEST}/events/${id}`);
  await expect(page.getByText("Riverside", { exact: true })).toBeVisible();
  await expect(page.getByText("₹650").first()).toBeVisible();
});

test("an event can be set to go live later, and that can be called off", async ({ page }) => {
  const go = await write(page, "later");
  await page.getByLabel(/^Later/).check();
  await page.locator('input[type="datetime-local"]').fill("2030-01-15T10:00");
  await go.click();
  await go.click();
  await page.getByRole("button", { name: /^Schedule/ }).click();
  await page.getByRole("dialog", { name: "Schedule this event?" }).getByRole("button", { name: "Schedule event" }).click();
  await expect(page.getByRole("dialog", { name: "Successfully scheduled" })).toContainText("2030");
  const event = await page.context().newPage();
  await event.goto(new URL((await page.getByRole("dialog").getByRole("link", { name: "Open event" }).getAttribute("href"))!, STAFF).href);
  await expect(event.getByText("Scheduled", { exact: true }).first()).toBeVisible();
  await expect(event.getByText("On sale", { exact: true })).toHaveCount(0);
  await event.close();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Cancel publishing" }).click();
  await expect(page.getByRole("button", { name: "Cancel publishing" })).toHaveCount(0);
});
