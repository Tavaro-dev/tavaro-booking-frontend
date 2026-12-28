import { expect, test, type Page } from "@playwright/test";
import { signIn, STAFF } from "./sign-in";

/* A phone's keyboard leaves about 320px of the screen, and a tablet's on its side about 380px. The box being typed in has to stay in view above it. */
const SCREENS = [["phone", 390, 760, 320], ["tablet", 768, 1024, 600], ["tablet on its side", 1024, 768, 380]] as const;
const GALA = `${STAFF}/events/gala`;

/** Taps every box in the pop-up, or on the page if there is none, and lists the ones the keyboard would hide. */
async function hidden(page: Page, where: string, [, width, tall, short]: (typeof SCREENS)[number]) {
  const bad: string[] = [];
  const open = page.locator("dialog[open]");
  const boxes = ((await open.count()) ? open.last() : page.locator("body")).locator("input:not([type=checkbox], [type=radio], [type=file], [type=hidden], [type=range], [type=color], [inert] *):enabled:visible, textarea:enabled:visible");
  const count = await boxes.count();
  if (!count) bad.push(`${where}: nothing to type in`);
  for (let i = 0; i < count; i++) {
    const box = boxes.nth(i);
    await box.focus();
    await page.setViewportSize({ width, height: short });
    const wrong = await box.evaluate(async (el: HTMLInputElement) => {
      for (let n = 0; n < 12; n++) await new Promise(requestAnimationFrame);
      el.scrollIntoView({ block: "nearest", behavior: "instant" }); // a phone does this itself when its keyboard opens
      const r = el.getBoundingClientRect();
      const name = el.labels?.[0]?.textContent?.slice(0, 24) || el.getAttribute("aria-label") || el.name;
      if (parseFloat(getComputedStyle(el).fontSize) < 16) return `${name}: an iPhone would zoom in, its text is under 16px`;
      const popup = el.closest("dialog")?.getBoundingClientRect();
      if (popup && popup.height < Math.min(innerHeight * 0.6, el.closest("dialog")!.scrollHeight)) return `${name}: pop-up only ${Math.round(popup.height)}px tall`;
      const seen = (y: number) => { const top = document.elementFromPoint(r.left + Math.min(20, r.width / 2), y); return !!top && (el.contains(top) || !!el.labels && [...el.labels].some((l) => l.contains(top))); };
      return seen(r.top + 4) && seen(Math.min(r.bottom, r.top + 48) - 4) ? "" : `${name}: hidden, at ${Math.round(r.top)} to ${Math.round(r.bottom)} of ${innerHeight}`;
    });
    if (wrong) bad.push(`${where}: ${wrong}`);
    await page.setViewportSize({ width, height: tall });
  }
  return bad;
}

for (const screen of SCREENS) {
  const [name, width, height] = screen;
  test.describe(`typing on a ${name}`, () => {
    test.use({ viewport: { width, height }, isMobile: true, hasTouch: true });
    test.beforeEach(({ page }) => page.setDefaultTimeout(6000));

    test("staff pop-ups", async ({ page }) => {
      await signIn(page);
      const bad: string[] = [];
      for (const [path, button] of [[`${GALA}/bookings`, "Add booking"], [`${GALA}?tab=tickets`, "Add ticket"], [`${GALA}/guest-lists`, /create a guest list/i], [`${STAFF}/organizers`, /add organizer/i]] as const) {
        await page.goto(path);
        await page.getByRole("button", { name: button }).first().click();
        await expect(page.locator("dialog[open]")).toBeVisible();
        bad.push(...(await hidden(page, `${path} ${button}`, screen)));
      }
      expect(bad).toEqual([]);
    });

    test("staff pages", async ({ page }) => {
      await signIn(page);
      const bad: string[] = [];
      for (const path of ["/", "/bookings", "/customers", "/account", "/settings", "/staff", "/events/gala?tab=dates", "/events/gala?tab=form", "/events/gala?tab=details", "/events/new"]) {
        await page.goto(STAFF + path);
        await expect(page.locator("h1").first()).toBeVisible();
        if (path === "/settings") await page.getByLabel(/^Business name/).fill("Tavaro Nights"); // brings up the bar that saves
        bad.push(...(await hidden(page, path, screen)));
      }
      expect(bad).toEqual([]);
    });

    test("booking a ticket", async ({ page }) => {
      await page.goto("http://localhost:3101/");
      await page.getByRole("link", { name: "Book · from ₹500" }).click();
      await page.getByRole("button", { name: "Add General", exact: true }).click();
      await page.getByRole("button", { name: /^Add to cart/ }).click();
      await page.getByRole("button", { name: /details|continue|checkout/i }).click();
      await page.getByLabel("Full name").waitFor();
      expect(await hidden(page, "Your details", screen)).toEqual([]);
    });

    test("the door", async ({ page }) => {
      await signIn(page);
      await page.goto("http://localhost:3113/");
      await expect(page.getByRole("heading", { name: "Winter Gala" })).toBeVisible();
      await page.getByRole("link", { name: /scan tickets/i }).click();
      await expect(page.getByRole("navigation", { name: "Ways to let guests in" })).toBeVisible();
      const bad = await hidden(page, "Scan", screen);
      await page.getByRole("navigation", { name: "Ways to let guests in" }).getByRole("button").last().click();
      expect([...bad, ...(await hidden(page, "Guests", screen))]).toEqual([]);
    });
  });
}
