import { expect, test, type Page } from "@playwright/test";
import { agree, signIn, STAFF } from "./sign-in";

/* Each test has its own event with a few bookings: see world.ts. */

const addBooking = async (page: Page, own: string, count = "2") => {
  await signIn(page, own);
  await page.goto(`${STAFF}/events/lab-${own}-show/bookings`);
  await page.getByRole("button", { name: "Add booking" }).click();
  const box = page.getByRole("dialog", { name: "Add booking" });
  await box.getByLabel("Name", { exact: true }).fill("Tara Sen");
  await box.getByLabel("Phone").fill("9876501234");
  await box.getByLabel("Email").fill("tara@example.com");
  await box.getByLabel("How many General").fill(count);
  return box;
};

test("a caller who has paid cash is booked", async ({ page }) => {
  const box = await addBooking(page, "cash");
  await box.getByRole("button", { name: "Book and email tickets" }).click(); // how they paid is still missing
  await expect(box.getByText("Choose how they are paying.")).toBeVisible();
  await box.getByLabel("Cash").check();
  await expect(box.getByRole("status").filter({ hasText: "Paid in cash" })).toContainText("₹1,000");
  await box.getByRole("button", { name: "Book and email tickets" }).click();
  await expect(page.getByRole("dialog", { name: "Tara Sen is booked" })).toContainText("tara@example.com");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("row", { name: /Tara Sen/ })).toContainText("Paid");
});

test("a caller gets a payment link, and is marked as paid later", async ({ page }) => {
  const box = await addBooking(page, "link");
  await box.getByLabel(/Send a payment link/).check();
  await box.getByRole("button", { name: "Hold and send link" }).click();
  const held = page.getByRole("dialog", { name: "Tickets held for Tara Sen" });
  await expect(held.getByLabel("Payment link")).toHaveValue(/\/orders\//);
  await expect(held.getByRole("link", { name: "Send on WhatsApp" })).toHaveAttribute("href", /wa\.me\/919876501234/);
  await page.keyboard.press("Escape");

  await page.getByRole("row", { name: /Tara Sen/ }).click();
  await page.getByRole("button", { name: "Mark as paid" }).click();
  const how = page.getByRole("dialog", { name: "How did Tara Sen pay?" });
  await expect(how.getByRole("button", { name: "Mark as paid" })).toBeDisabled();
  await how.getByLabel("UPI").check();
  await how.getByRole("button", { name: "Mark as paid" }).click();
  await expect(page.getByText("Tara Sen is marked as paid. Tickets were emailed to tara@example.com.")).toBeVisible();
  await expect(page.getByRole("row", { name: /Tara Sen/ })).toContainText("Paid");
});

test("held tickets can be let go again", async ({ page }) => {
  const box = await addBooking(page, "letgo");
  await box.getByLabel(/Send a payment link/).check();
  await box.getByRole("button", { name: "Hold and send link" }).click();
  await expect(page.getByRole("dialog", { name: "Tickets held for Tara Sen" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("row", { name: /Tara Sen/ }).click();
  await page.getByRole("button", { name: "Cancel booking" }).click();
  await agree(page, "Cancel booking");
  await expect(page.getByText("Tara Sen's booking was cancelled.")).toBeVisible();
  await expect(page.getByRole("row", { name: /Tara Sen/ })).toHaveCount(0);
});

test("more tickets than the date has room for are refused, and what was typed stays", async ({ page }) => {
  const box = await addBooking(page, "toomany", "99");
  await box.getByLabel("Cash").check();
  await box.getByRole("button", { name: "Book and email tickets" }).click();
  await expect(box.getByText("Not enough places are left on that date.")).toBeVisible();
  await expect(box.getByLabel("Name", { exact: true })).toHaveValue("Tara Sen");
});

test("a booking is cancelled, its refund is marked as sent, and nothing is left to do", async ({ page }) => {
  await signIn(page, "refund");
  await page.goto(`${STAFF}/bookings`);
  await page.getByRole("row", { name: /Asha Rao/ }).click();
  await page.getByRole("dialog", { name: "Asha Rao" }).getByRole("button", { name: "Cancel booking" }).click();
  await agree(page, "Cancel booking");
  await expect(page.getByText("Asha Rao's booking was cancelled. ₹500 is now due as a refund.")).toBeVisible();

  await page.goto(`${STAFF}/bookings?status=refund_due`);
  for (const who of ["Asha Rao", "Kabir Khan"]) {
    await page.getByRole("row", { name: new RegExp(who) }).click();
    await page.getByRole("dialog", { name: who }).getByRole("button", { name: "Mark refunded" }).click();
    await agree(page, "Mark refunded");
    await expect(page.getByText(`${who}'s booking is marked as refunded.`)).toBeVisible();
  }
  await page.goto(`${STAFF}/bookings?status=refunded`);
  await expect(page.getByText("Asha Rao").first()).toBeVisible();
  await page.goto(`${STAFF}/dashboard`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Send \d+ refund/ })).toHaveCount(0);
});

test("tickets are sent again, and a note about a customer is kept", async ({ page }) => {
  await signIn(page, "again");
  await page.goto(`${STAFF}/bookings`);
  await page.getByRole("row", { name: /Meera Iyer/ }).click();
  const slip = page.getByRole("dialog", { name: "Meera Iyer" });
  await slip.getByRole("button", { name: "Send tickets again" }).click();
  await agree(page, "Send tickets again");
  await expect(page.getByText("Tickets sent to meera@example.com.")).toBeVisible();

  await page.getByRole("row", { name: /Meera Iyer/ }).click();
  await slip.getByRole("link", { name: "See this customer" }).click();
  await page.getByLabel("Notes").fill("Needs a seat near the aisle");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Note saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Notes")).toHaveValue("Needs a seat near the aisle");
});
