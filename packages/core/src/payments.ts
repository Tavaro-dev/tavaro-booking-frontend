/**
 * Payments go through Razorpay when its keys are set. Without them, development gets a pretend payment and
 * production takes no bookings at all, so tickets can never be given away by a missing setting.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { confirmPayment, type Provider } from "./orders.ts";

const env = (name: string) => process.env[name] || "";

export function paymentProvider(): Provider | "off" {
  if (env("RAZORPAY_KEY_ID") && env("RAZORPAY_KEY_SECRET") && env("RAZORPAY_WEBHOOK_SECRET")) return "razorpay";
  return process.env.NODE_ENV === "production" ? "off" : "test";
}

async function razorpay<T>(path: string, body?: object): Promise<T> {
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Basic ${Buffer.from(`${env("RAZORPAY_KEY_ID")}:${env("RAZORPAY_KEY_SECRET")}`).toString("base64")}`,
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Razorpay ${path.split("/")[1]} answered ${res.status}`);
  return res.json() as Promise<T>;
}

/** Opens a payment for the order with the provider; returns the provider's id for it. */
export async function openPayment(provider: Provider, order: { id: string; code: string; total: number }): Promise<string> {
  if (provider === "test") return `test_${order.id}`;
  return (await razorpay<{ id: string }>("/orders", { amount: order.total, currency: "INR", receipt: order.code })).id;
}

function signed(message: string, signature: string, secret: string): boolean {
  if (!secret) return false;
  const expected = createHmac("sha256", secret).update(message).digest();
  const given = Buffer.from(signature, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

type RazorpayPayment = { id: string; order_id: string | null; amount: number; currency: string; status: string };

async function record(p: RazorpayPayment) {
  if (p.status !== "captured" || p.currency !== "INR" || !p.order_id) return undefined;
  return confirmPayment({ provider: "razorpay", providerOrderId: p.order_id, paymentId: p.id, amount: p.amount });
}

/** The guest's browser says it has paid. Checks the signature, then asks Razorpay itself. */
export async function confirmFromBrowser(providerOrderId: string, paymentId: string, signature: string) {
  if (!signed(`${providerOrderId}|${paymentId}`, signature, env("RAZORPAY_KEY_SECRET"))) return undefined;
  const payment = await razorpay<RazorpayPayment>(`/payments/${encodeURIComponent(paymentId)}`);
  return payment.order_id === providerOrderId ? record(payment) : undefined;
}

/** Razorpay's own message, which arrives even if the guest closed the page. False = not from Razorpay. */
export async function handleWebhook(rawBody: string, signature: string): Promise<boolean> {
  if (!signed(rawBody, signature, env("RAZORPAY_WEBHOOK_SECRET"))) return false;
  const event = JSON.parse(rawBody) as { event: string; payload: { payment?: { entity: RazorpayPayment } } };
  if (event.event === "payment.captured" && event.payload.payment) await record(event.payload.payment.entity);
  return true;
}
