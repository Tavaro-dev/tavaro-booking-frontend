import { expect, test, type Locator } from "@playwright/test";
import { agree, GUEST, signIn, STAFF } from "./sign-in";

/* Running an event that is already on sale. Each test has its own: see world.ts. */
const at = (own: string, tab: string) => `${STAFF}/events/lab-${own}-show?tab=${tab}`;

test("someone waiting is offered a place", async ({ page }) => {
  await signIn(page, "wait");
  await page.goto(at("wait", "waitlist"));
  await page.getByRole("button", { name: "Offer a place" }).click();
  await agree(page, "Offer a place");
  await expect(page.getByText(/^Offered until/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Offer a place" })).toHaveCount(0);
});

test("someone is taken off the waitlist", async ({ page }) => {
  await signIn(page, "wait-off");
  await page.goto(at("wait-off", "waitlist"));
  await page.getByRole("button", { name: "Remove" }).click();
  await agree(page, "Remove");
  await expect(page.getByText("Waiting Wanda")).toHaveCount(0);
});

test("dates are added, given more places and deleted, but not below what is booked", async ({ page }) => {
  await signIn(page, "dates");
  await page.goto(at("dates", "dates"));
  const add = page.locator("form").filter({ has: page.getByRole("button", { name: "Add date" }) });
  await add.getByLabel("Date and time").fill("2031-03-08T19:30");
  await add.getByLabel(/^Places/).fill("25");
  await add.getByRole("button", { name: "Add date" }).click();
  await expect(page.getByText("Date added.")).toBeVisible();
  const mine = page.getByLabel(/^Places on .*2031/);
  await expect(mine).toHaveValue("25");
  await mine.fill("30");
  const formOf = (box: Locator) => box.locator("xpath=ancestor::form");
  const card = formOf(mine);
  await card.getByRole("button", { name: "Save" }).click();
  await expect(card.getByText("Saved.")).toBeVisible();

  const first = page.getByLabel(/^Places on/).first(); // five people are coming
  await first.fill("2");
  await formOf(first).getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("5 are already booked, so it can't go lower.")).toBeVisible();

  await page.getByRole("button", { name: "Delete", exact: true }).click(); // only the new date has no bookings
  await agree(page, "Delete date");
  await expect(mine).toHaveCount(0);
});

test("a ticket is added, changed and deleted, and guests see its new price", async ({ page }) => {
  await signIn(page, "tickets");
  await page.goto(at("tickets", "tickets"));
  await page.getByRole("button", { name: "Add ticket" }).click();
  const panel = page.getByRole("dialog");
  await panel.getByLabel("Name").fill("Balcony");
  await panel.getByLabel("Quantity").fill("20");
  await panel.getByLabel("Price, ₹").fill("750");
  await panel.getByRole("button", { name: /^(Save|Add ticket)$/ }).click();
  await expect(panel).toBeHidden();
  await page.getByRole("button", { name: "Edit Balcony" }).click();
  await panel.getByLabel("Price, ₹").fill("900");
  await panel.getByRole("button", { name: "Save", exact: true }).click();
  await expect(panel).toBeHidden();

  const guest = await page.context().newPage();
  await guest.goto(`${GUEST}/events/lab-tickets-show`);
  await expect(guest.getByText("Balcony", { exact: true })).toBeVisible();
  await expect(guest.getByText("₹900").first()).toBeVisible();

  await expect(page.getByRole("button", { name: "Delete", exact: true })).toHaveCount(1); // General is sold, so it stays
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await agree(page, "Delete ticket");
  await expect(page.getByRole("button", { name: "Edit Balcony" })).toHaveCount(0);
});

test("a guest list is made, filled by pasting, and deleted", async ({ page }) => {
  await signIn(page, "lists");
  await page.goto(`${STAFF}/events/lab-lists-show/guest-lists`);
  await page.getByRole("button", { name: "Create a guest list" }).click();
  await page.getByLabel("Name of the list").fill("Sponsors");
  await page.getByLabel(/Most people on it/).fill("4");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.getByRole("button", { name: "Paste many guests into Sponsors" }).click();
  await page.getByRole("dialog").getByLabel(/^Guests/).fill("Asha Rao, asha@example.com, 2\nRavi Kumar\nOne Toomany");
  await page.getByRole("button", { name: "Add guests" }).click();
  await expect(page.getByText("These were left out. Fix them and add again.")).toBeVisible(); // four fit, this would be the fifth
  await expect(page.getByRole("dialog").getByLabel(/^Guests/)).toHaveValue("One Toomany");
  await page.getByRole("dialog").getByLabel(/^Guests/).fill("");
  await page.keyboard.press("Escape");
  await expect(page.getByText("4 of 4 people")).toBeVisible();
  await page.getByRole("button", { name: "Remove Ravi Kumar" }).click();
  await expect(page.getByText("Ravi Kumar is off Sponsors.")).toBeVisible();
  await page.getByRole("button", { name: "Delete Sponsors" }).click();
  await agree(page, "Delete list");
  await expect(page.getByText("Sponsors deleted.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No guest lists yet" })).toBeVisible();
});

test("an event is taken off sale, put back, and cancelled for good", async ({ page }) => {
  await signIn(page, "cancel");
  await page.goto(`${STAFF}/events/lab-cancel-show`);
  await page.getByRole("button", { name: "Take off sale" }).click();
  await agree(page, "Take off sale");
  await page.getByRole("button", { name: "Put on sale" }).click();
  await expect(page.getByRole("button", { name: "Take off sale" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel event" }).click();
  await agree(page, "Cancel event");
  await expect(page.getByRole("button", { name: "Take off sale" })).toHaveCount(0);
  await page.goto(`${STAFF}/bookings?status=refund_due`);
  await expect(page.getByRole("row", { name: /Asha Rao/ })).toContainText("Refund due"); // everyone who paid is owed it back
});

test("an organizer is added, and stays after a refresh", async ({ page }) => {
  await signIn(page, "organizers");
  await page.goto(`${STAFF}/organizers`);
  await page.getByRole("button", { name: /add organizer/i }).first().click();
  const panel = page.getByRole("dialog", { name: "Add an organizer" });
  await panel.getByRole("button", { name: "Save organizer" }).click();
  await expect(panel.locator("[aria-invalid=true]").first()).toBeFocused(); // no name yet
  await panel.getByLabel(/^Name/).fill("Moonlit Arts");
  await panel.getByRole("button", { name: "Save organizer" }).click();
  await expect(panel).toBeHidden();
  await page.goto(`${STAFF}/organizers`);
  await expect(page.getByText("Moonlit Arts").first()).toBeVisible();
});

test("a team account is opened, given a new password, closed and opened again", async ({ page }) => {
  await signIn(page, "team");
  await page.goto(`${STAFF}/staff`);
  const add = page.locator("form").filter({ has: page.getByRole("button", { name: "Add to team" }) });
  const fill = async (email: string) => { await add.getByLabel("Name", { exact: true }).fill("Gita Rao"); await add.getByLabel("Email").fill(email); await add.getByRole("button", { name: "Add to team" }).click(); };
  await fill("lab-team@lab.example.com"); // taken
  await expect(add.getByText("Someone already uses that email.")).toBeVisible();
  await fill("gita@example.com");
  await expect(add.getByText(/Their first password is first-Password-1/)).toBeVisible();

  const gita = page.getByRole("listitem").filter({ hasText: "gita@example.com" });
  await gita.getByRole("button", { name: "New password" }).click();
  await agree(page, "Make new password");
  await expect(gita.getByText(/New password: fresh-Password-2/)).toBeVisible();
  await gita.getByRole("button", { name: "Close account" }).click();
  await agree(page, "Close account");
  await expect(gita.getByText(/account closed/)).toBeVisible();
  await gita.getByRole("button", { name: "Reopen" }).click();
  await expect(gita.getByRole("button", { name: "Close account" })).toBeVisible();
});
