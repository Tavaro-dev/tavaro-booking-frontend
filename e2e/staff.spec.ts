import { expect, test } from "@playwright/test";
import { agree, signIn, STAFF } from "./sign-in";
import { write } from "./write-event";

/* Refunds, what each person may do, the code at sign in, and changes that cross. Each test has its own account: see world.ts. */

test("a refund is sent from the booking", async ({ page }) => {
  await signIn(page, "sendone");
  await page.goto(`${STAFF}/bookings?status=refund_due`);
  await page.getByRole("button", { name: "Kabir Khan" }).click();
  await page.getByRole("dialog", { name: "Kabir Khan" }).getByRole("button", { name: "Send refund" }).click();
  await agree(page, "Send refund");
  await expect(page.getByText("Kabir Khan's refund was sent.")).toBeVisible();
  await page.goto(`${STAFF}/bookings?status=refunded`);
  await expect(page.getByRole("button", { name: "Kabir Khan" })).toBeVisible();
});

test("every refund of a cancelled event is sent at once", async ({ page }) => {
  await signIn(page, "sendall");
  await page.goto(`${STAFF}/events/lab-sendall-show`);
  await page.getByRole("button", { name: "Cancel event" }).click();
  await agree(page, "Cancel event");
  await expect(page.getByText("5 bookings are due a refund.")).toBeVisible();
  await page.getByRole("button", { name: "Send all refunds" }).click();
  await agree(page, "Send all refunds");
  await expect(page.getByText("Nobody is waiting for money")).toBeVisible(); // it took three rounds
  await expect(page.getByRole("button", { name: "Send all refunds" })).toHaveCount(0);
});

test("what an admin switched off for someone is not offered to them", async ({ page }) => {
  await signIn(page, "blocked");
  await page.goto(`${STAFF}/bookings`);
  await expect(page.getByRole("link", { name: "Download" })).toHaveCount(0);
  await page.getByRole("button", { name: "Asha Rao" }).click();
  const slip = page.getByRole("dialog", { name: "Asha Rao" });
  await expect(slip.getByRole("button", { name: "Send tickets again" })).toBeVisible();
  await expect(slip.getByRole("button", { name: "Cancel booking" })).toHaveCount(0);
  await page.goto(`${STAFF}/events/lab-blocked-show`);
  await expect(page.getByRole("button", { name: "Take off sale" })).toBeVisible();
  for (const name of ["Cancel event", "Send all refunds"]) await expect(page.getByRole("button", { name })).toHaveCount(0);
  for (const file of ["bookings", "customers"]) expect((await page.request.get(`${STAFF}/${file}/export`)).status()).toBe(403);
});

test("an admin chooses what someone may do", async ({ page }) => {
  await signIn(page, "powers");
  await page.goto(`${STAFF}/staff`);
  const add = page.locator("form").filter({ has: page.getByRole("button", { name: "Add to team" }) });
  await add.getByLabel("Name", { exact: true }).fill("Gita Rao");
  await add.getByLabel("Email").fill("gita@example.com");
  await add.getByRole("button", { name: "Add to team" }).click();
  const gita = page.getByRole("listitem").filter({ hasText: "gita@example.com" });
  const refunds = gita.getByLabel("Send refunds");
  await expect(refunds).toBeChecked();
  await refunds.uncheck();
  await gita.getByRole("button", { name: "Save" }).click();
  await expect(gita.getByText("Saved.")).toBeVisible();
  await page.reload();
  await expect(refunds).not.toBeChecked();
  await expect(gita.getByLabel("Cancel bookings and events")).toBeChecked();
});

test("signing in asks for the code from the email", async ({ page }) => {
  await page.goto(`${STAFF}/login`);
  await page.getByLabel("Email").fill("lab-code@lab.example.com");
  await page.getByLabel("Password", { exact: true }).fill("only-for-these-tests");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await page.goto(`${STAFF}/dashboard`); // the password alone opens nothing
  await page.waitForURL("**/login");
  await page.goto(`${STAFF}/login?code=1`);
  await page.getByLabel("Code").fill("000000");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That code isn't right, or it has run out.")).toBeVisible();
  await page.getByLabel("Code").fill("123456");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
});

test("a customer's details are removed when they ask", async ({ page }) => {
  await signIn(page, "erase");
  await page.goto(`${STAFF}/bookings`);
  await page.getByRole("button", { name: "Ravi Kumar" }).click();
  await page.getByRole("link", { name: "See this customer" }).click();
  await page.getByRole("button", { name: "Remove details" }).click();
  await agree(page, "Remove details");
  await page.waitForURL("**/customers");
  await page.goto(`${STAFF}/bookings`);
  await expect(page.getByRole("button", { name: "Asha Rao" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ravi Kumar" })).toHaveCount(0);
});

test("the fee is the one the booking system charges", async ({ page }) => {
  await signIn(page, "fee");
  await page.goto(`${STAFF}/settings?tab=payments`);
  await expect(page.getByText(/Razorpay usually takes 3% of each payment, plus 18% GST/)).toBeVisible();
});

test("nobody writes over a change someone else just made", async ({ page, context }) => {
  const go = await write(page, "clash");
  await go.click();
  await go.click();
  await page.getByRole("button", { name: "Publish now" }).click();
  await page.getByRole("dialog", { name: "Publish this event?" }).getByRole("button", { name: "Publish now" }).click();
  const done = page.getByRole("dialog", { name: "Successfully created" });
  const href = await done.getByRole("link", { name: "Open event" }).getAttribute("href");
  await page.keyboard.press("Escape");

  // Two people have its details open. The first one saves.
  const [one, two] = [await context.newPage(), await context.newPage()];
  for (const tab of [one, two]) await tab.goto(new URL(`${href!.split("?")[0]}?tab=details`, STAFF).href);
  await one.getByLabel("Title").fill("River Lights at Dusk");
  await one.getByRole("button", { name: "Save details" }).click();
  await expect(one.getByText("Saved.")).toBeVisible();
  await two.getByLabel("Title").fill("Boats");
  await two.getByRole("button", { name: "Save details" }).click();
  await expect(two.getByText(/Someone else changed this event/)).toBeVisible();

  // And the builder, still open from before, asks first.
  const steps = page.getByRole("list", { name: "Steps" });
  await steps.getByRole("button", { name: "Publish" }).click();
  await steps.getByRole("button", { name: "Category and tags" }).click();
  await page.getByLabel("Category").selectOption("Corporate");
  await steps.getByRole("button", { name: "Review" }).click();
  const send = async (answer: string) => {
    await page.getByRole("button", { name: /^(Update|Publish changes|Send changes)/ }).first().click();
    const box = page.getByRole("dialog").getByRole("button", { name: /^(Update|Publish|Send)/ });
    if (await box.isVisible()) await box.click();
    await agree(page, answer);
  };
  await send("Go back");
  await expect(page.getByText(/Nothing of yours was sent/).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await send("Publish mine anyway");
  await expect(page.getByText("Updated. Guests see the changes now.")).toBeVisible();
});
