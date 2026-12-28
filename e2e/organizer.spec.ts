import { expect, test, type Page } from "@playwright/test";
import { early } from "./early";
import { signIn } from "./sign-in";

test.use({ baseURL: "http://localhost:3112" });

test("every page asks a visitor to sign in", async ({ page, request }) => {
  expect((await request.get("/dashboard", { maxRedirects: 0 })).status()).toBe(307);
  for (const path of ["/", "/dashboard", "/bookings", "/customers", "/finance", "/reports", "/settings", "/events/gala/bookings", "/bookings/export", "/customers/export", "/reports/export?what=days"]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/login$/);
  }
});

test("signing in before the page is ready still works, and keeps the password out of the address", async ({ page }) => {
  const seen = await early(page, "/login", async () => {
    await page.getByLabel("Email").fill("organizer@example.com");
    await page.getByLabel("Password", { exact: true }).fill("only-for-these-tests");
    await page.getByRole("button", { name: "Sign in" }).click();
  });
  await page.waitForURL("**/dashboard");
  expect(seen.filter((url) => url.includes("password="))).toEqual([]);
});

test("the theme is there before the page's code has loaded", async ({ page }) => {
  await page.route(/\/_next\/static\/.*\.js/, (route) => route.abort());
  await page.goto("/login");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("a wrong password is refused", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("organizer@example.com");
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("form").getByRole("alert")).toBeVisible();
});

test("the dashboard, finance and reports show real numbers", async ({ page }) => {
  await signIn(page);
  await expect(page.getByText("22 people booked in the last 7 days")).toBeVisible();
  await expect(page.getByRole("link", { name: "Asha Rao" })).toBeVisible();
  await page.goto("/finance");
  await expect(page.getByText("₹11,500").first()).toBeVisible();
  await expect(page.getByRole("cell", { name: /Guest 3/ })).toBeVisible();
  await page.getByRole("link", { name: "Last 7 days" }).click();
  await expect(page).toHaveURL(/from=\d{4}-\d\d-\d\d&to=/);
  await page.goto("/reports");
  await expect(page.getByRole("cell", { name: "General" })).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download each day" }).click()]);
  expect(file.suggestedFilename()).toMatch(/^days-.*\.csv$/);
});

test("the dashboard leads with the soonest event and what is waiting", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("region", { name: "Sold Out Show" })).toBeVisible(); // the system lists it last
  await expect(page.getByRole("link", { name: "Send 1 refund" })).toBeVisible();
  await page.getByRole("link", { name: "1 booking is waiting for payment" }).click();
  await expect(page).toHaveURL(/\/bookings\?status=waiting/);
  await expect(page.getByText("caller@example.com")).toBeVisible();
});

test("Events: a row opens its event, and its own links go where they say", async ({ page }) => {
  await signIn(page);
  await page.goto("/");
  const row = page.getByRole("listitem").filter({ hasText: "Winter Gala" });
  await row.getByRole("link", { name: "1 refund due" }).click();
  await expect(page).toHaveURL(/\/events\/gala\/bookings\?status=refund_due/);
  await page.goto("/");
  await row.click();
  await expect(page).toHaveURL(/\/events\/gala$/);
});

for (const [name, width, height] of [["phone", 360, 740], ["tablet", 768, 1024], ["laptop", 1024, 768]] as const) {
  test(`nothing runs off the screen on a ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await signIn(page);
    for (const path of ["/dashboard", "/", "/bookings", "/events/gala", "/events/gala/bookings", "/events/gala?tab=dates", "/events/gala?tab=tickets", "/customers", "/finance", "/reports", "/settings", "/staff", "/organizers", "/account"]) {
      await page.goto(path);
      await expect(page.locator("h1").first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0);
    }
    await page.goto("/");
    await page.getByRole("button", { name: "Manage Winter Gala" }).click();
    const menu = (await page.getByRole("navigation", { name: "Manage Winter Gala" }).boundingBox())!;
    expect(menu.y).toBeGreaterThanOrEqual(0);
    expect(menu.y + menu.height).toBeLessThanOrEqual(height);
  });
}

test("bookings come a page at a time, and a search looks through all of them", async ({ page }) => {
  await signIn(page);
  await page.goto("/events/gala/bookings");
  await expect(page.getByText("1 to 10 of 23")).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("11 to 20 of 23")).toBeVisible();
  await page.getByLabel("Search bookings").fill("asha");
  await expect(page.getByText("1 to 1 of 1")).toBeVisible();
  await expect(page).toHaveURL(/\?q=asha$/);
  await page.reload();
  await expect(page.getByText("1 to 1 of 1")).toBeVisible();
  await page.goto("/customers");
  await expect(page.getByText("1 to 10 of 23")).toBeVisible();
});

test("Bookings shows every event at once, and a booking opens with what can be done about it", async ({ page }) => {
  await signIn(page);
  await page.goto("/bookings");
  await expect(page.getByText("1 to 10 of 23")).toBeVisible();
  await page.getByRole("row", { name: /Phone Caller/ }).click(); // anywhere on the row
  const slip = page.getByRole("dialog", { name: "Phone Caller" });
  await expect(slip.getByRole("button", { name: "Mark as paid" })).toBeVisible();
  await expect(slip.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /wa\.me\/919876500000/);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Asha Rao" }).press("Enter"); // and from the keyboard
  await page.getByRole("dialog", { name: "Asha Rao" }).getByRole("button", { name: "Cancel booking" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel booking" }).click();
  await expect(page.getByText("Asha Rao's booking was cancelled. ₹500 is now due as a refund.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByLabel("Totals").getByRole("button", { name: "See 1 booking" }).last().click();
  await expect(page).toHaveURL(/\?status=refund_due$/);
  await expect(page.getByRole("row", { name: /Guest 3 / })).toBeVisible();
  await expect(page.getByText("1 to 1 of 1")).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download" }).click()]);
  expect(file.suggestedFilename()).toBe("bookings.csv");
});

test("Add booking on Bookings asks which event first", async ({ page }) => {
  await signIn(page);
  await page.goto("/bookings");
  await page.getByRole("button", { name: "Add booking" }).click();
  await page.getByRole("dialog", { name: "Which event is it for?" }).getByRole("button", { name: "Winter Gala" }).click();
  await expect(page.getByRole("dialog", { name: "Add booking" })).toBeVisible();
  await expect(page.getByLabel("Event", { exact: true })).toHaveValue("gala");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\?event=gala$/);
});

test("an unfinished event is saved for the whole team", async ({ page, browser }) => {
  await signIn(page);
  await page.goto("/events/build?template=blank");
  await page.getByLabel(/title|name of/i).first().fill("Harvest Night");
  await expect(page.getByText("Changes are saved")).toBeVisible();
  await expect(page).toHaveURL(/draft=/);
  const address = page.url();

  const other = await (await browser.newContext({ baseURL: "http://localhost:3112" })).newPage(); // a teammate, on their own computer
  await signIn(other);
  await other.goto("/");
  await expect(other.getByText("Harvest Night")).toBeVisible();
  await other.goto(address);
  await other.getByLabel(/title|name of/i).first().fill("Harvest Party");
  await expect(other.getByText("Changes are saved")).toBeVisible();

  await page.getByLabel(/title|name of/i).first().fill("Harvest Ball");
  await expect(page.getByText("Someone else changed this event")).toBeVisible();
  await page.getByRole("button", { name: "Keep mine" }).click();
  await expect(page.getByText("Changes are saved")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(/title|name of/i).first()).toHaveValue("Harvest Ball");
});

test("the event page is built in four short parts, and none can be left half done", async ({ page }) => {
  await signIn(page);
  await page.goto("/events/build?template=blank");
  const parts = page.getByRole("list", { name: "Steps" });
  const go = page.getByRole("button", { name: "Continue", exact: true });
  await go.click();
  await expect(page.getByRole("alert").filter({ hasText: "title" })).toBeVisible();
  await expect(page.getByLabel(/Event title/)).toBeFocused();

  await parts.getByRole("button", { name: "More details" }).click();
  await page.getByText("Line-up", { exact: true }).click();
  await page.getByLabel("Name", { exact: true }).fill("Asha Rao");
  await page.getByRole("button", { name: "Add name" }).click();
  await expect(page.getByText("1 added")).toBeVisible();
  await page.getByRole("button", { name: "Continue to tickets" }).click(); // goes back to the first box that needs work
  await expect(page.getByLabel(/Event title/)).toBeFocused();

  await page.getByLabel(/Event title/).fill("Lantern Walk");
  await page.getByLabel(/Summary/).fill("A quiet walk by the lake");
  await go.click();
  await expect(page.getByRole("heading", { level: 1, name: "Date and time" })).toBeVisible();
  await page.getByLabel("Date", { exact: true }).fill("2030-05-04");
  await go.click();
  await page.getByLabel("Venue").fill("Lake Gate");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue("2030-05-04");
  await go.click();
  await expect(page.getByLabel("Venue")).toHaveValue("Lake Gate");
  await go.click();
  await expect(page.getByText("Your page is ready")).toBeVisible();
  await page.getByRole("button", { name: "Continue to tickets" }).click();
  await expect(page).toHaveURL(/step=tickets/);
});

test("publishing is three short parts and a last look, which leads to what is missing", async ({ page }) => {
  await signIn(page);
  await page.goto("/events/build?template=party&step=publish&tab=find");
  const go = page.getByRole("button", { name: "Continue", exact: true });
  await go.click();
  await expect(page.getByLabel("Type")).toBeFocused();
  await expect(page.getByRole("alert").filter({ hasText: "Choose a category." })).toBeVisible();
  await page.getByLabel("Type").selectOption("Concert or performance");
  await page.getByLabel("Category").selectOption("Wellness");
  await go.click();

  await page.getByLabel(/People with the password/).check();
  await go.click();
  await expect(page.getByLabel(/Event password/)).toBeFocused();
  await page.getByLabel(/People with the link/).check();
  await page.getByLabel(/^Later/).check();
  await go.click();
  await expect(page.getByRole("alert").filter({ hasText: "Choose when to publish." })).toBeVisible();
  await page.getByLabel(/^Now/).check();
  await go.click();
  await expect(page.getByRole("heading", { level: 1, name: "Refunds" })).toBeVisible();
  await go.click();

  await expect(page.getByRole("heading", { level: 1, name: "Review and publish" })).toBeVisible();
  await expect(page.getByText("Only people with the link")).toBeVisible();
  await page.getByRole("button", { name: "Publish now" }).click(); // it can't go out yet
  const todo = page.getByRole("region", { name: "To do before publishing" });
  await expect(todo).toBeFocused();
  await expect(page.getByRole("dialog")).toBeHidden();
  await todo.getByRole("button", { name: "Fix: Add the venue." }).click();
  await expect(page.getByLabel("Venue")).toBeFocused();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Review and publish" })).toBeVisible();
});

test("what an older version kept in the browser moves to the team once", async ({ page }) => {
  await page.goto("/login");
  await page.evaluate(() => localStorage.setItem("tavaro-event-draft", JSON.stringify({ title: "Old Browser Event" })));
  await signIn(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem("tavaro-moved"))).toBe("1");
  await page.goto("/");
  await expect(page.getByText("Old Browser Event")).toHaveCount(1);
});

test("settings are shared", async ({ page }) => {
  await signIn(page);
  await page.goto("/settings");
  await page.getByLabel(/business name|name/i).first().fill("Tavaro Events");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByLabel(/business name|name/i).first()).toHaveValue("Tavaro Events");
});

test("a side panel asks before it throws away what was typed", async ({ page }) => {
  await signIn(page);
  await page.goto("/organizers");
  const panel = page.getByRole("dialog", { name: /organizer/i });
  const ask = page.getByText("Close without saving?");
  const open = () => page.getByRole("button", { name: "Add organizer" }).first().click();
  await open();
  await page.keyboard.press("Escape"); // nothing typed, so nothing to ask
  await expect(panel).toBeHidden();

  await open();
  const about = panel.getByLabel("About them");
  await about.fill("Runs the spring fair");
  for (let i = 0; i < 3; i++) { // a browser lets a repeated Esc through on its own
    await page.keyboard.press("Escape");
    await expect(ask).toBeVisible();
    await page.getByRole("button", { name: "Go back" }).click();
    await expect(about).toHaveValue("Runs the spring fair");
  }
  await panel.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Close without saving" }).click();
  await expect(panel).toBeHidden();
});

test("a form says what is wrong, and which box it is in", async ({ page }) => {
  await signIn(page);
  await page.goto("/organizers");
  await page.getByRole("button", { name: "Add organizer" }).first().click();
  const panel = page.getByRole("dialog", { name: /organizer/i });
  await panel.getByLabel("Email").first().fill("not an email");
  await panel.getByRole("button", { name: /^(Save|Add)/ }).last().click();
  await expect(panel.getByRole("alert").last()).toContainText("above to save");
  const wrong = panel.locator("[aria-invalid=true]");
  await expect(wrong.first()).toBeFocused();
  for (const box of await wrong.all()) await expect(page.locator(`[id="${await box.getAttribute("aria-describedby")}"]`)).not.toBeEmpty();
});

test("the ticket panel goes to the box to fix, even under Advanced settings", async ({ page }) => {
  await signIn(page);
  await page.goto("/events/gala?tab=tickets");
  await page.getByRole("button", { name: /^Edit/ }).first().click();
  const panel = page.getByRole("dialog", { name: "Edit ticket" });
  const save = panel.getByRole("button", { name: "Save", exact: true });
  const name = panel.getByLabel("Name"), kept = await name.inputValue();
  await name.fill("");
  await save.click();
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription("Give the ticket a name.");

  await name.fill(kept);
  await expect(panel.locator("[aria-invalid=true]")).toHaveCount(0); // fixing it takes the mark away
  await panel.getByText("Advanced settings").click();
  await panel.getByLabel("Min per booking").fill("5");
  await panel.getByLabel("Max per booking").fill("2");
  await panel.getByText("Advanced settings").click();
  await expect(panel.getByLabel("Min per booking")).toBeHidden();
  await save.click();
  await expect(panel.getByLabel("Min per booking")).toBeFocused();
  await expect(panel.locator("[aria-invalid=true]")).toHaveCount(2);
});

test("changing a password says it worked, from both apps", async ({ page }) => {
  for (const app of ["http://localhost:3112", "http://localhost:3113"]) {
    await signIn(page);
    await page.goto(`${app}/account`);
    await page.getByLabel("Current password").fill("only-for-these-tests");
    await page.getByLabel("New password", { exact: true }).fill("another-long-password");
    await page.getByLabel("New password again").fill("another-long-password");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText("Your password is changed. Sign in with the new one.")).toBeVisible();
    await page.context().clearCookies();
  }
});

test("typing in the event builder before it is ready never shows a title that isn't kept", async ({ page }) => {
  await signIn(page);
  await early(page, "/events/build", async () => {
    const title = page.getByLabel(/title/i).first();
    await title.waitFor();
    await title.click({ force: true });
    await page.keyboard.type("Too soon");
    await expect(title).toHaveValue("");
  });
  const title = page.getByLabel(/title/i).first();
  await expect(page.locator("[inert]")).toHaveCount(0); // ready now
  await title.fill("Lake Day");
  await expect(page.getByRole("heading", { name: "Lake Day" }).first()).toBeVisible();
});
