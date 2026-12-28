import { defineConfig, devices } from "@playwright/test";

// The three built apps, each on its own port, against a pretend booking-backend. Run `npm run build` first.
const app = (name: string, port: number, API: string) => ({
  cwd: `apps/${name}`, command: name === "scanner" ? "node live.mjs" : `npx next start -p ${port}`, url: `http://localhost:${port}/${name === "customer" ? "" : "login"}`, reuseExistingServer: false, timeout: 60_000,
  env: { NODE_ENV: "production", HOSTNAME: "0.0.0.0", PORT: String(port), BOOKING_API_URL: API, BFF_INTERNAL_KEY: "", COOKIE_DOMAIN: "", ORGANIZER_URL: "http://localhost:3112", SCANNER_URL: "http://localhost:3113" },
});

export const apps = (api: string) => [app("customer", 3101, api), app("organizer", 3112, api), app("scanner", 3113, api)];
const API = "http://127.0.0.1:4790";

export default defineConfig({
  testDir: "./e2e",
  testIgnore: "real/**",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  timeout: 30_000,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { trace: "retain-on-failure", timezoneId: "Asia/Kolkata", locale: "en-IN" },
  projects: [
    { name: "computer", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", testMatch: /customer|scanner/, use: { ...devices["Pixel 7"] } },
  ],
  webServer: [{ command: "node e2e/backend.ts", url: API, reuseExistingServer: false }, ...apps(API)],
});
