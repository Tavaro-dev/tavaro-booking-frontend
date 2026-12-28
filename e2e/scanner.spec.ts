import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { agree, DOOR, signIn, STAFF } from "./sign-in";

test("the gate opens after signing in, and shows today's date", async ({ page }) => {
  await page.goto("http://localhost:3113/");
  await expect(page).toHaveURL("http://localhost:3112/login"); // one sign in for both apps
  await page.getByLabel("Email").fill("organizer@example.com");
  await page.getByLabel("Password", { exact: true }).fill("only-for-these-tests");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
  await page.goto("http://localhost:3113/");
  await expect(page.getByRole("heading", { name: "Winter Gala" })).toBeVisible();
  await expect(page.getByText("of 22 people in")).toBeVisible();
});

/* From here each test has its own event and guests: see world.ts. Tickets are coded ASHA-1, RAVI-1 to RAVI-3, and so on. */

const openDoor = async (page: Page, own: string, info: TestInfo) => {
  await signIn(page, `${own}-${info.project.name}`);
  await enter(page);
};
const enter = async (page: Page) => {
  await page.goto(DOOR);
  await page.getByRole("link", { name: /scan tickets/i }).click();
  await expect(page.getByRole("heading", { name: "Lantern Walk" })).toBeVisible();
};
const scan = async (page: Page, code: string) => {
  await page.getByLabel("Or type the code under the QR").fill(code);
  await page.getByRole("button", { name: "Check", exact: true }).click();
};
const next = (page: Page) => page.getByRole("button", { name: "Scan next" }).click();

test("a ticket gets its guest in once, and never twice", async ({ page }, info) => {
  await openDoor(page, "once", info);
  await expect(page.getByText("0 of 5 arrived")).toBeVisible();
  await scan(page, "ASHA-1");
  await expect(page.getByText("Let in", { exact: true })).toBeVisible();
  await expect(page.getByText("Asha Rao")).toBeVisible();
  await expect(page.getByText("1 of 5 arrived")).toBeVisible();
  await expect(page.getByText("Let in", { exact: true })).toBeHidden(); // a plain entry clears by itself for the next guest
  await scan(page, "ASHA-1");
  await expect(page.getByText("Already used")).toBeVisible();
  await expect(page.getByText(/by Olive Organizer/)).toBeVisible();
  await expect(page.getByText("1 of 5 arrived")).toBeVisible();
});

test("the door refuses a cancelled ticket, one for another date, and one it doesn't know", async ({ page }, info) => {
  await openDoor(page, "refuse", info);
  for (const [code, title, line] of [["KABI-1", "Cancelled", "This booking was cancelled"], ["DIVY-1", "Wrong date", "This ticket is for Lantern Walk"], ["NOPE-1", "Not a valid ticket", "We have no ticket with this code"]]) {
    await scan(page, code);
    await expect(page.getByText(title, { exact: true })).toBeVisible();
    await expect(page.getByText(line)).toBeVisible();
    await next(page);
  }
  await expect(page.getByText("0 of 5 arrived")).toBeVisible();
});

test("a group comes in with one scan, and it can be taken back", async ({ page }, info) => {
  await openDoor(page, "group", info);
  await scan(page, "RAVI-2");
  await expect(page.getByText("General · guest 2 of 3")).toBeVisible();
  await page.getByRole("button", { name: "Let in the other 2" }).click();
  await expect(page.getByText("3 let in")).toBeVisible();
  await expect(page.getByText("3 of 5 arrived")).toBeVisible();
  await page.getByRole("button", { name: "Undo all 3" }).click();
  await expect(page.getByText("Undone")).toBeVisible();
  await expect(page.getByText("0 of 5 arrived")).toBeVisible();
  await next(page);
  await scan(page, "MEER-1"); // the section is something to tell the guest, so it stays up
  await expect(page.getByText("Balcony")).toBeVisible();
});

test("with no signal nothing is let in, and the same ticket works afterwards", async ({ page }, info) => {
  await openDoor(page, "offline", info);
  await page.route("**/api/gate/*", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await scan(page, "ASHA-1");
  await expect(page.getByText("Not checked")).toBeVisible();
  await page.unroute("**/api/gate/*");
  await next(page);
  await scan(page, "ASHA-1");
  await expect(page.getByText("Let in", { exact: true })).toBeVisible();
});

test("a guest without their ticket is found by name, let in, and undone", async ({ page }, info) => {
  await openDoor(page, "names", info);
  await page.getByRole("button", { name: "Guests" }).click();
  await page.getByRole("searchbox").fill("ravi");
  await expect(page.getByText("Asha Rao")).toBeHidden();
  await page.getByText("Ravi Kumar").click();
  await page.getByRole("button", { name: "Let in General 1" }).click();
  await expect(page.getByText("1 of 3 in")).toBeVisible();
  await page.getByRole("button", { name: "Let in the other 2" }).click();
  await expect(page.getByText("All in")).toBeVisible();
  await expect(page.getByText("3 of 5 arrived")).toBeVisible();
  await page.getByRole("button", { name: "Undo General 2" }).click();
  await agree(page, "Undo entry");
  await expect(page.getByText("2 of 3 in")).toBeVisible();
  await page.getByRole("searchbox").fill("nobody at all");
  await expect(page.getByText(/Nobody for this date matches/)).toBeVisible();
});

test("someone put on a guest list in the office can be let in at the door", async ({ page }, info) => {
  const own = `list-${info.project.name}`;
  await signIn(page, own);
  await page.goto(`${STAFF}/events/lab-${own}-show/guest-lists`);
  await page.getByRole("button", { name: "Create a guest list" }).click();
  await page.getByLabel("Name of the list").fill("Press");
  await page.getByRole("button", { name: "Create list" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Nila Das");
  await page.getByLabel("Extra people").fill("1");
  await page.getByRole("button", { name: "Add to Press" }).click();
  await expect(page.getByText("Nila Das is on Press.")).toBeVisible();

  await enter(page);
  await expect(page.getByText("and 0 of 2 from guest lists")).toBeVisible();
  await page.getByRole("button", { name: "Guests" }).click();
  await page.getByText("Nila Das").click();
  await page.getByRole("button", { name: "Let in all 2" }).click();
  await expect(page.getByText("and 2 of 2 from guest lists")).toBeVisible();

  await page.goto(`${STAFF}/events/lab-${own}-show/guest-lists`); // the office sees it, so the list can't be deleted now
  await expect(page.getByText("Arrived", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Delete Press" }).click();
  await expect(page.getByText(/has already arrived, so the list can't be deleted/)).toBeVisible();
});
