import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { early } from "./early";

test.use({ baseURL: "http://localhost:3101" });

const fillDetails = async (page: Page) => {
  for (const [label, value] of [["Full name", "Asha Rao"], ["Email", "asha@example.com"], ["Phone", "9876543210"], ["Billing address", "1 Lake Road"], ["City", "Hyderabad"], ["State", "Telangana"], ["PIN code", "500001"]]) await page.getByLabel(label).fill(value);
};

test("a guest books and pays", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Winter Gala" })).toBeVisible();
  await page.getByRole("link", { name: "Book · from ₹500" }).click();
  await page.getByRole("button", { name: "Add General", exact: true }).click();
  await page.getByRole("button", { name: /^Add to cart/ }).click();
  await page.getByRole("button", { name: /details|continue|checkout/i }).click();
  await fillDetails(page);
  await page.getByRole("button", { name: /pay/i }).click();
  await page.waitForURL(/\/orders\//);
  await expect(page.getByText("Test payment")).toBeVisible();
  await page.getByRole("button", { name: /pay/i }).click();
  await expect(page.getByText("TV-9001").first()).toBeVisible();
  await expect(page.getByText("See you there.")).toBeVisible();
});

test("a guest joins the waitlist of a sold-out event", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Sold out. Join the waitlist" }).click();
  await page.getByRole("button", { name: /, sold out$/ }).nth(1).click(); // the second date can be chosen too
  await page.getByRole("button", { name: "Join the waitlist for General" }).click();
  await page.getByLabel("Full name").fill("Waiting Wanda");
  await page.getByLabel("Email").fill("wanda@example.com");
  await page.getByLabel("How many").selectOption("2");
  await page.getByRole("button", { name: "Join the waitlist" }).click();
  await expect(page.getByText("You're on the waitlist.")).toBeVisible();
});

test("an event that isn't on sale says so, and a missing booking is a 404", async ({ page, request }) => {
  expect((await request.get("/orders/nothing")).status()).toBe(404);
  await page.goto("/events/nothing");
  await expect(page.getByRole("heading", { name: "This event isn't on sale." })).toBeVisible();
});

/* Used before the page is ready: nothing typed may reach the address, and the click still counts. */

test("an event password typed early opens the event", async ({ page }) => {
  const seen = await early(page, "/events/secret", async () => {
    await page.getByLabel("Event password").fill("only-for-invited-guests");
    await page.getByRole("button", { name: "Open event" }).click();
  });
  await expect(page.getByRole("heading", { name: "Choose your tickets" })).toBeVisible();
  expect(seen.filter((url) => /[?&]password=/.test(url))).toEqual([]);
});

test("a discount code typed early is checked", async ({ page, context }) => {
  await context.addCookies([{ name: "event_secret", value: "let-in", url: "http://localhost:3101" }]);
  const seen = await early(page, "/events/secret", async () => {
    await page.getByText("Have a code?").click();
    await page.getByLabel("Your code").fill("EARLY10");
    await page.getByRole("button", { name: "Use code" }).click();
  });
  await expect(page.getByText("That code doesn't work for this event.")).toBeVisible();
  expect(seen.filter((url) => /[?&]code=/.test(url))).toEqual([]);
});

test("answers sent early after booking are saved", async ({ page, request }) => {
  const api = "http://127.0.0.1:4790/api/v1/store";
  const event = (await (await request.get(`${api}/events/secret`)).json()).data;
  const { token } = (await (await request.post(`${api}/orders`, { data: { slotId: event.slots[0].id, items: [{ ticketTypeId: event.ticketTypes[0].id, count: 1 }], buyer: { name: "Asha Rao", email: "asha@example.com" } } })).json()).data;
  await request.post(`${api}/orders/current/pay-test`, { headers: { "x-order-token": token } });
  const seen = await early(page, `/orders/${token}`, async () => {
    await page.getByLabel(/^Any allergies/).fill("Peanuts");
    await page.getByRole("button", { name: "Send answers" }).click();
  });
  await expect(page.getByText("Thank you. Your answers are saved.")).toBeVisible();
  expect(seen.filter((url) => url.includes("Peanuts"))).toEqual([]);
  const order = await (await request.get(`${api}/orders/current`, { headers: { "x-order-token": token } })).json();
  expect(order.data.answers).toMatchObject([{ value: "Peanuts" }]);
});

test("a refresh keeps the tickets and what was typed", async ({ page }) => {
  const toDetails = async () => { await page.getByRole("button", { name: /^Add to cart/ }).click(); await page.getByRole("button", { name: /details|continue|checkout/i }).click(); };
  await page.goto("/events/gala");
  await page.getByRole("button", { name: "Add General", exact: true }).click();
  await page.getByRole("button", { name: "Add one General" }).click();
  await expect(page.getByRole("button", { name: /^Add to cart/ })).toContainText("₹1,000");
  await toDetails();
  await page.getByLabel("Full name").fill("Asha Rao");
  await page.reload();
  await expect(page.getByRole("button", { name: /^Add to cart/ })).toContainText("₹1,000");
  await page.goto("/events/full"); // looking at another event loses nothing
  await page.goto("/events/gala");
  await expect(page.getByRole("button", { name: /^Add to cart/ })).toContainText("₹1,000");
  await toDetails();
  await expect(page.getByLabel("Full name")).toHaveValue("Asha Rao");
});

test("Add, a date and the waitlist work when pressed before the page is ready", async ({ page, context }) => {
  await early(page, "/events/gala", () => page.getByRole("button", { name: "Add General", exact: true }).click());
  await expect(page.getByRole("button", { name: /^Add to cart/ })).toContainText("₹500");
  const other = await context.newPage();
  await early(other, "/events/full", () => other.getByRole("button", { name: "Join the waitlist for General" }).click());
  await expect(other.getByLabel("Full name")).toBeVisible();
  const third = await context.newPage();
  await early(third, "/events/full", () => third.getByRole("button", { name: /, sold out$/ }).nth(1).click());
  await expect(third.getByRole("button", { name: /, sold out$/ }).nth(1)).toHaveAttribute("aria-pressed", "true");
});

/* Each of these has its own event: see world.ts. */

const toPayment = async (page: Page, event: string) => {
  await page.goto(`/events/lab-${event}-show`);
  await page.getByRole("button", { name: "Add General", exact: true }).click();
  await page.getByRole("button", { name: /^Add to cart/ }).click();
  await page.getByRole("button", { name: "Continue to details" }).click();
  await fillDetails(page);
  await page.getByRole("button", { name: /pay/i }).click();
};

test("a discount code takes money off, all the way to the payment", async ({ page }) => {
  await page.goto("/events/lab-code-show");
  await page.getByRole("button", { name: "Add General", exact: true }).click();
  await page.getByText("Have a code?").click();
  await page.getByLabel("Your code").fill("early20");
  await page.getByRole("button", { name: "Use code" }).click();
  await expect(page.getByRole("button", { name: /^Add to cart/ })).toContainText("₹400");
  await page.goto("/events/lab-code-show"); // it is kept, like the tickets
  await expect(page.getByRole("button", { name: /^Add to cart/ })).toContainText("₹400");
  await page.getByRole("button", { name: /^Add to cart/ }).click();
  await page.getByRole("button", { name: "Continue to details" }).click();
  await fillDetails(page);
  await page.getByRole("button", { name: /pay/i }).click();
  await expect(page.getByRole("button", { name: "Pay ₹400" })).toBeVisible();
});

test("tickets that sell out during checkout: the guest is told, and keeps what they typed", async ({ page }) => {
  await toPayment(page, "gone");
  await expect(page.getByText("Sorry, there aren't enough tickets left. Please choose fewer, or another date.")).toBeVisible();
  await expect(page).toHaveURL(/\/events\/lab-gone-show/);
  await expect(page.getByLabel("Full name")).toHaveValue("Asha Rao");
});

test("changing tickets before paying lets them go, and keeps the details", async ({ page }) => {
  await toPayment(page, "change");
  await page.waitForURL(/\/orders\//);
  const order = page.url();
  await page.getByRole("button", { name: "Change tickets" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Change tickets" }).click();
  await page.waitForURL(/\/events\/lab-change-show/);
  await expect(page.getByRole("button", { name: /^Add to cart/ })).toContainText("₹500");
  await page.goto(order);
  await expect(page.getByRole("heading", { name: "This booking was cancelled." })).toBeVisible();
});

test("Razorpay: a closed window and a refused payment book nothing, and trying again works", async ({ page }) => {
  // Never the real thing: this stands in for Razorpay's script, and the test says what happens in its window.
  await page.route("https://checkout.razorpay.com/**", (r) => r.fulfill({
    contentType: "text/javascript",
    body: "window.Razorpay = class { constructor(o) { this.o = o; } on(_, then) { this.failed = then; } open() { window.box = this; } };",
  }));
  await toPayment(page, "razorpay");
  await page.waitForURL(/\/orders\//);
  const inWindow = async (what: "close" | "fail" | "pay") => {
    await page.waitForFunction(() => "box" in window);
    await page.evaluate((act) => {
      const box = (window as any).box;
      delete (window as any).box;
      if (act === "fail") box.failed({ error: { description: "The bank said no." } });
      if (act === "pay") void box.o.handler({ razorpay_order_id: "order_pretend", razorpay_payment_id: "pay_good", razorpay_signature: "x" });
      else box.o.modal.ondismiss();
    }, what);
  };
  const again = page.getByRole("alertdialog").getByRole("button", { name: "Try again" });
  await page.getByRole("button", { name: "Pay ₹500" }).click();
  await inWindow("close");
  await expect(page.getByRole("alertdialog")).toContainText("Payment not finished");
  await again.click();
  await inWindow("fail");
  await expect(page.getByRole("alertdialog")).toContainText("The bank said no.");
  await again.click();
  await inWindow("pay");
  await expect(page.getByRole("heading", { name: "Your ticket is booked." })).toBeVisible();
});
/** A booking made straight at the pretend backend, for an event of its own. */
const booked = async (request: APIRequestContext, name: string, pay = true, who = "Asha Rao") => {
  const api = "http://127.0.0.1:4790/api/v1/store";
  const event = (await (await request.get(`${api}/events/lab-${name}-show`)).json()).data;
  const { token } = (await (await request.post(`${api}/orders`, { data: { slotId: event.slots[0].id, items: [{ ticketTypeId: event.ticketTypes[0].id, count: 1 }], buyer: { name: who, email: "asha@example.com" } } })).json()).data;
  if (pay) await request.post(`${api}/orders/current/pay-test`, { headers: { "x-order-token": token } });
  return `/orders/${token}`;
};

test("a guest asks for a refund from their booking, and sees that it was sent", async ({ page, request }) => {
  await page.goto(await booked(request, "ask"));
  await page.getByText("Ask for a refund").click();
  await page.getByLabel(/Why can't you come/).fill("My train was cancelled");
  await page.getByRole("button", { name: "Send my request" }).click();
  await expect(page.getByText(/You asked for a refund\. We'll write to asha@example\.com/)).toBeVisible();
  await page.reload();
  await expect(page.getByText("Ask for a refund")).toHaveCount(0);
});

test("a booking that can't be refunded offers nothing", async ({ page, request }) => {
  await page.goto(await booked(request, "norefund"));
  await expect(page.getByRole("heading", { name: "Your ticket is booked." })).toBeVisible();
  await expect(page.getByText("Ask for a refund")).toHaveCount(0);
});

test("free tickets held for a guest are booked only when they say so", async ({ page, request }) => {
  await page.goto(await booked(request, "free", false));
  await expect(page.getByText("There is nothing to pay.")).toBeVisible();
  await page.getByRole("button", { name: "Book now" }).click();
  await expect(page.getByRole("heading", { name: "Your ticket is booked." })).toBeVisible();
});

test("many dates are one list, and at ten tickets the rest say why", async ({ page }) => {
  await page.goto("/events/lab-many-show");
  const dates = page.getByRole("combobox", { name: "Date" });
  await expect(dates.locator("option")).toHaveCount(14);
  await dates.selectOption({ index: 5 });
  await page.getByRole("button", { name: "Add General", exact: true }).click();
  for (let i = 1; i < 10; i++) await page.getByRole("button", { name: "Add one General" }).click();
  await expect(page.getByRole("button", { name: "Limit reached" })).toBeDisabled();
  await expect(page.getByText(/You can book 10 tickets at a time/)).toBeVisible();
});

test("an event over several days shows its last day too", async ({ page }) => {
  await page.goto("/events/lab-days-show");
  await expect(page.getByText(/, \d\d \w+ \d{4} to \w+, \d\d \w+ \d{4}/).first()).toBeVisible();
});

test("a wrong phone number is explained in our words", async ({ page }) => {
  await page.goto("/events/lab-phone-show");
  await page.getByRole("button", { name: "Add General", exact: true }).click();
  await page.getByRole("button", { name: /^Add to cart/ }).click();
  await page.getByRole("button", { name: "Continue to details" }).click();
  await fillDetails(page);
  await page.getByLabel("Phone").fill("0000000000");
  await page.getByRole("button", { name: /pay/i }).click();
  expect(await page.getByLabel("Phone").evaluate((x: HTMLInputElement) => x.validationMessage)).toMatch(/phone/i);
  await page.getByLabel("Phone").fill("9876543210");
  await page.getByRole("button", { name: /pay/i }).click();
  await page.waitForURL(/\/orders\//);
});

test("an amount below the least or above the most is changed, and the guest is told", async ({ page }) => {
  await page.goto("/events/lab-gift-show");
  await page.getByRole("button", { name: "Add General", exact: true }).click();
  await page.getByRole("button", { name: /^Add to cart/ }).click();
  const amount = page.getByRole("spinbutton");
  await amount.fill("50");
  await amount.blur();
  await expect(page.getByText("The least is ₹100, so we changed it.")).toBeVisible();
  await amount.fill("99999999");
  await amount.blur();
  await expect(page.getByText("The most is ₹10,00,000, so we changed it.")).toBeVisible();
});

test("a very long name keeps the ticket page in place", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(await booked(request, "longname", true, "Wolfeschlegelsteinhausenbergerdorff".repeat(3)));
  await expect(page.getByRole("heading", { name: "Your ticket is booked." })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
