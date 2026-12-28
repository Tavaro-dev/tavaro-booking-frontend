import type { Page } from "@playwright/test";

export const STAFF = "http://localhost:3112", GUEST = "http://localhost:3101", DOOR = "http://localhost:3113";

/** Signs in to the staff site. `own` gives the test a venue nobody else touches (see world.ts): its event is `lab-<own>-show`, called Lantern Walk. A full email address is used as it is. */
export async function signIn(page: Page, own = "") {
  await page.goto(`${STAFF}/login`);
  await page.getByLabel("Email").fill(own.includes("@") ? own : own ? `lab-${own}@lab.example.com` : "organizer@example.com");
  await page.getByLabel("Password", { exact: true }).fill("only-for-these-tests");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/dashboard");
}

/** Presses the button in the "Are you sure?" pop-up. */
export const agree = (page: Page, name: string | RegExp) => page.getByRole("alertdialog").getByRole("button", { name }).click();
