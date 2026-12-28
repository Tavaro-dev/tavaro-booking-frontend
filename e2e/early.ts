import type { Page } from "@playwright/test";

/** Opens a page and uses it before its scripts have arrived, as on a slow phone. Gives back every address that was asked for. */
export async function early(page: Page, path: string, act: () => Promise<void>) {
  const seen: string[] = [];
  page.on("request", (r) => seen.push(r.url()));
  let ready = () => {};
  const held = new Promise<void>((done) => { ready = done; });
  await page.route("**/_next/static/**/*.js", async (route) => { await held; await route.continue(); });
  await page.goto(path, { waitUntil: "commit" });
  await act();
  ready();
  return seen;
}
