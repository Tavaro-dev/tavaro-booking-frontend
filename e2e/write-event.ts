import { expect, type Page } from "@playwright/test";
import { signIn, STAFF } from "./sign-in";

/** Fills in everything an event needs, and stops at who can see it. */
export async function write(page: Page, own: string, title = "River Lights", date = "2031-05-04") {
  await signIn(page, own);
  const go = page.getByRole("button", { name: "Continue", exact: true });
  // A real photo, made by the browser itself, as the builder shrinks it.
  const photo = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 640; c.height = 360; c.getContext("2d")!.fillRect(0, 0, 640, 360); return c.toDataURL("image/png").split(",")[1]; });
  await page.goto(`${STAFF}/events/build?template=blank`);
  await expect(async () => { // again if the page wasn't listening yet
    await page.locator('input[type="file"]').setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: Buffer.from(photo, "base64") });
    await expect(page.getByText("Change photo")).toBeVisible({ timeout: 3000 });
  }).toPass();
  await page.getByLabel(/Event title/).fill(title);
  await page.getByLabel(/Summary/).fill("Lamps on the water");
  await go.click();
  await page.getByLabel("Date", { exact: true }).fill(date);
  await go.click();
  await page.getByLabel("Venue").fill("River Gate");
  await go.click();
  await page.getByRole("button", { name: "Continue to tickets" }).click();

  await page.getByRole("button", { name: /^Paid/ }).click();
  const panel = page.getByRole("dialog");
  await panel.getByLabel(/^Name/).fill("Riverside");
  await panel.getByLabel("Quantity").fill("60");
  await panel.getByLabel("Price, ₹").fill("650");
  await panel.getByRole("button", { name: /^(Save|Add ticket)$/ }).click();
  await expect(panel).toBeHidden();

  await page.getByRole("list", { name: "Steps" }).getByRole("button", { name: "Publish" }).click();
  await page.getByLabel("Type").selectOption("Concert or performance");
  await page.getByLabel("Category").selectOption("Wellness");
  await go.click();
  return go;
}
