import { expect, test } from "@playwright/test";
import { agree, GUEST, signIn, STAFF } from "./sign-in";

/* Mistakes that were found once, and must not come back. */

test("a caller paying online is charged the payment fee, and one paying cash is not", async ({ page }) => {
  await signIn(page, "linkfee");
  await page.goto(`${STAFF}/events/lab-linkfee-show/bookings`);
  await page.getByRole("button", { name: "Add booking" }).click();
  const box = page.getByRole("dialog", { name: "Add booking" });
  await box.getByLabel("How many General").fill("2");
  await box.getByLabel("Cash").check();
  await expect(box.getByRole("status").filter({ hasText: "Paid in cash" })).toContainText("₹1,000");
  await expect(box.getByText("Payment fee")).toHaveCount(0);
  await box.getByLabel(/link/i).check();
  await expect(box.getByText("Payment fee")).toBeVisible();
  await expect(box.getByText("₹1,035.40").first()).toBeVisible();
});

test("a refund request is found, read and declined", async ({ page }) => {
  await signIn(page, "asked");
  await page.getByRole("link", { name: /Answer 1 refund request/ }).click();
  await page.getByRole("row", { name: /Asha Rao/ }).click();
  const slip = page.getByRole("dialog", { name: "Asha Rao" });
  await expect(slip.getByText(/My train was cancelled/)).toBeVisible();
  await slip.getByRole("button", { name: "Decline refund" }).click();
  await agree(page, "Decline refund");
  await expect(page.getByText("Asha Rao was told they can't have a refund.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Refund requests/ })).toHaveCount(0);
  await expect(page.getByRole("row", { name: /Asha Rao/ })).toContainText("Paid");
});

test("GST is turned on for an event already on sale", async ({ page }) => {
  await signIn(page, "gst");
  await page.goto(`${STAFF}/events/lab-gst-show?tab=tickets`);
  await page.getByRole("button", { name: "Edit General" }).click();
  const panel = page.getByRole("dialog");
  await panel.getByText("Advanced settings").click();
  await panel.getByLabel(/Charge GST/).check();
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/General is saved\. Guests who book it now pay GST/)).toBeVisible();
  await page.goto(`${GUEST}/events/lab-gst-show`);
  await expect(page.getByText(/GST/).first()).toBeVisible();
});

test("the GST collected is on Finance and in the booking", async ({ page }) => {
  await signIn(page);
  await page.goto(`${STAFF}/finance`);
  await expect(page.getByText("GST in it")).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "GST" })).toBeVisible();
  await page.goto(`${STAFF}/bookings`);
  await page.getByRole("row", { name: /Asha Rao/ }).click();
  await expect(page.getByRole("dialog", { name: "Asha Rao" }).getByText("₹76.27")).toBeVisible();
});

test("a very long name keeps the page in place", async ({ page }) => {
  await signIn(page, "long");
  for (const width of [390, 820, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${STAFF}/bookings`);
    await expect(page.getByText(/^Wolfeschlegel/).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}px`).toBe(true);
    const row = await page.getByRole("row", { name: /Wolfeschlegel/ }).boundingBox();
    expect(row!.x + row!.width, `${width}px`).toBeLessThanOrEqual(width);
    await page.goto(`${STAFF}/bookings?view=full`);
    await expect(page.getByText(/^Wolfeschlegel/).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `everything, ${width}px`).toBe(true);
  }
});

test("a message about one guest goes away when the next is refused", async ({ page }) => {
  await signIn(page, "nextguest");
  await page.goto(`${STAFF}/events/lab-nextguest-show/guest-lists`);
  await page.getByRole("button", { name: "Create a guest list" }).click();
  await page.getByLabel("Name of the list").fill("Press");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Nila Das");
  await page.getByRole("button", { name: "Add to Press" }).click();
  await expect(page.getByText("Nila Das is on Press.")).toBeVisible();
  await page.getByLabel("Name", { exact: true }).fill("Omar Ali");
  await page.getByLabel("Email").fill("omar@");
  await page.getByRole("button", { name: "Add to Press" }).click();
  await expect(page.getByText("Nila Das is on Press.")).toHaveCount(0);
});

test("a password of spaces is refused", async ({ page }) => {
  await signIn(page);
  await page.goto(`${STAFF}/account`);
  await page.getByLabel("Current password").fill("only-for-these-tests");
  await page.getByLabel("New password", { exact: true }).fill(" ".repeat(14));
  await page.getByLabel("New password again").fill(" ".repeat(14));
  await expect(page.getByRole("button", { name: "Change password" })).toBeDisabled();
});
