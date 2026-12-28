import { expect, test, type Page } from "@playwright/test";
import { agree, DOOR, GUEST, STAFF } from "../sign-in";
import { write } from "../write-event";

const title = `River Lights ${Date.now().toString(36)}`;
const date = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10); // later than the last day for refunds

const book = async (page: Page, id: string, name: string, more = 0) => {
  await page.goto(`${GUEST}/events/${id}`);
  await page.getByRole("button", { name: "Add Riverside", exact: true }).click();
  for (let i = 0; i < more; i++) await page.getByRole("button", { name: "Add one Riverside" }).click();
  await page.getByRole("button", { name: /^Add to cart/ }).click();
  await page.getByRole("button", { name: "Continue to details" }).click();
  for (const [label, value] of [["Full name", name], ["Email", `${name.split(" ")[0].toLowerCase()}@example.com`], ["Phone", "9876543210"], ["Billing address", "1 Lake Road"], ["City", "Hyderabad"], ["State", "Telangana"], ["PIN code", "500001"]]) await page.getByLabel(label).fill(value);
  await page.getByLabel(/news and offers/).check();
  await page.getByRole("button", { name: /pay/i }).click();
  await page.waitForURL(/\/orders\//);
  await expect(page.getByText("Test payment")).toBeVisible(); // stops here if real payments were ever on
  await page.getByRole("button", { name: /^Pay ₹/ }).click();
  await expect(page.getByRole("heading", { name: /booked\.$/ })).toBeVisible();
  return page.locator("article p").filter({ hasText: /^[A-Z0-9]{4}( [A-Z0-9]{1,4})+$/ }).allInnerTexts();
};

test("publish, book, scan, cancel and refund, on the real booking system", async ({ page, browser }) => {
  const go = await write(page, "admin@booking.local", title, date);
  await go.click();
  await go.click();
  await page.getByRole("button", { name: "Publish now" }).click();
  await page.getByRole("dialog", { name: "Publish this event?" }).getByRole("button", { name: "Publish now" }).click();
  await page.getByRole("dialog", { name: "Successfully created" }).getByRole("link", { name: "Open event" }).click();
  await page.waitForURL(/\/events\/(?!build)/);
  const id = /\/events\/([^/?]+)/.exec(page.url())![1];

  const guest = await (await browser.newContext()).newPage();
  const asha = await book(guest, id, "Asha Rao", 1);
  expect(asha).toHaveLength(2);
  const [ravi] = await book(guest, id, "Ravi Kumar");
  const ravisPage = guest.url();

  // Ravi can't come, and asks for the money back.
  await guest.getByText("Ask for a refund", { exact: true }).click();
  await guest.getByLabel(/Why can't you come/).fill("My train was cancelled");
  await guest.getByRole("button", { name: "Send my request" }).click();
  await expect(guest.getByText(/You asked for a refund/)).toBeVisible();

  // The office sees both, and calls that one off.
  await page.goto(`${STAFF}/events/${id}/bookings`);
  await expect(page.getByRole("row", { name: /Asha Rao/ })).toContainText("₹1,330.68"); // 2 × ₹650, and the fee for paying online
  await page.getByRole("row", { name: /Ravi Kumar/ }).click();
  await expect(page.getByRole("dialog", { name: "Ravi Kumar" }).getByText(/My train was cancelled/)).toBeVisible();
  await page.getByRole("dialog", { name: "Ravi Kumar" }).getByRole("button", { name: "Cancel booking" }).click();
  await agree(page, "Cancel booking");
  await expect(page.getByText(/Ravi Kumar's booking was cancelled/)).toBeVisible();

  // Door staff have their own sign in, which leads straight to the door.
  const door = await (await browser.newContext()).newPage();
  await door.goto(`${STAFF}/login`);
  await door.getByLabel("Email").fill("gate@booking.local");
  await door.getByLabel("Password", { exact: true }).fill("only-for-these-tests");
  await door.getByRole("button", { name: "Sign in" }).click();
  await door.waitForURL(`${DOOR}/**`);
  await door.getByRole("listitem").filter({ hasText: title }).getByRole("link").first().click();
  const scan = async (code: string) => { await door.getByLabel("Or type the code under the QR").fill(code); await door.getByRole("button", { name: "Check", exact: true }).click(); };
  const next = () => door.getByRole("button", { name: "Scan next" }).click();
  await scan(asha[0]);
  await expect(door.getByText("Let in", { exact: true })).toBeVisible();
  await expect(door.getByText("1 of 2 arrived")).toBeVisible();
  await next();
  await scan(asha[0]);
  await expect(door.getByText("Already used")).toBeVisible();
  await next();
  await scan(ravi);
  await expect(door.getByText("Cancelled", { exact: true })).toBeVisible();

  // The team finds who came and wants news, and labels them.
  await page.goto(`${STAFF}/customers?event=${id}&habit=news&city=hyderabad`);
  const guests = page.getByRole("region", { name: "Customers", exact: true });
  await expect(guests.getByRole("link", { name: "Ravi Kumar" })).toHaveCount(0); // cancelled, so not one of its guests
  await guests.getByRole("listitem").first().getByRole("link").click();
  await page.getByRole("checkbox", { name: "VIP" }).check();
  await page.getByRole("button", { name: "Save labels" }).click();
  await expect(page.getByText("Labels saved.")).toBeVisible();
  await page.goto(`${STAFF}/customers?event=${id}&label=VIP`);
  await expect(guests.getByRole("listitem")).toHaveCount(1);
  await page.goto(`${STAFF}/customers/insights`);
  await expect(page.getByRole("heading", { name: "Where they live" })).toBeVisible();

  // The refund is sent, and the guest's own page says so.
  await page.goto(`${STAFF}/events/${id}/bookings?status=refund_due`);
  await page.getByRole("row", { name: /Ravi Kumar/ }).click();
  await page.getByRole("dialog", { name: "Ravi Kumar" }).getByRole("button", { name: "Send refund" }).click();
  await agree(page, "Send refund");
  await expect(page.getByText("Ravi Kumar's refund was sent.")).toBeVisible();
  await guest.goto(ravisPage);
  await expect(guest.getByRole("heading", { name: "This booking was refunded." })).toBeVisible();
});

test("a wrong password, and door staff in the office, are turned away", async ({ page }) => {
  await page.goto(`${STAFF}/login`);
  await page.getByLabel("Email").fill("gate@booking.local");
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email and password don't match.", { exact: false })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill("only-for-these-tests");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(`${DOOR}/**`);
  await page.goto(`${STAFF}/bookings`);
  await expect(page).not.toHaveURL(/\/bookings$/);
});
