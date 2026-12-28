import { defineConfig, devices } from "@playwright/test";
import { apps } from "./playwright.config";

/**
 * One full evening through the three built apps and the real booking-backend: `npm run test:real`, after `npm run build` here and in the backend.
 * It writes to the database it is given, so E2E_DATABASE_URL must be a throwaway one on this computer, with "test" in its name. Redis is kept in memory, payments are pretend and no email goes out.
 */
const { E2E_DATABASE_URL: db = "", BACKEND_DIR = "../../Backend/booking-backend" } = process.env;
if (!/@(localhost|127\.0\.0\.1)(:\d+)?\/\w*test\w*(\?|$)/.test(db)) throw new Error('Set E2E_DATABASE_URL to a throwaway database on this computer with "test" in its name, like postgresql://booking:booking@localhost:5432/booking_test');
const API = "http://127.0.0.1:4800";

export default defineConfig({
  testDir: "./e2e/real",
  workers: 1,
  timeout: 120_000,
  reporter: "list",
  use: { ...devices["Desktop Chrome"], trace: "retain-on-failure", timezoneId: "Asia/Kolkata", locale: "en-IN" },
  webServer: [
    {
      cwd: BACKEND_DIR, url: `${API}/api/v1/store/status`, reuseExistingServer: false, timeout: 90_000,
      command: "npx prisma migrate deploy && npx prisma db seed && node --experimental-transform-types --import ./scripts/memory.mjs dist/main.js",
      env: {
        NODE_ENV: "test", HOST: "127.0.0.1", PORT: "4800", DATABASE_URL: db, SEED_USER_PASSWORD: "only-for-these-tests", CUSTOMER_SITE_URL: "http://localhost:3101", BFF_INTERNAL_KEY: "", SMTP_URL: "", MAIL_DIRECTORY: "var/mail/test",
        PAYMENTS_MODE: "mock", RAZORPAY_KEY_ID: "rzp_test_mock", RAZORPAY_KEY_SECRET: "mock-razorpay-key-secret-32chars!!", RAZORPAY_WEBHOOK_SECRET: "mock-razorpay-webhook-secret-32", // never the real ones from the backend's .env
        JWT_ACCESS_SECRET: "test-jwt-access-secret-value-32ch", TICKET_TOKEN_SECRET: "test-ticket-token-secret-value-32ch", AUTH_THROTTLE_LIMIT: "100", THROTTLE_LIMIT: "10000", BOOKING_THROTTLE_LIMIT: "10000", CHECKIN_THROTTLE_LIMIT: "10000",
      },
    },
    ...apps(API),
  ],
});
