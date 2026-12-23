"use server";

import { cookies } from "next/headers";
import { hasPass, passName } from "@/lib/pass";
import { openEvent } from "@tavaro/core/access";
import { useCode as findCode } from "@tavaro/core/events";
import { answerQuestions, cancelOrder, confirmPayment, getOrder, OrderError, placeOrder, setProviderOrder } from "@tavaro/core/orders";
import { confirmFromBrowser, openPayment, paymentProvider } from "@tavaro/core/payments";

const FAILED = "Something went wrong on our side. Please try again.";

export async function openEventAction(id: string, password: string): Promise<boolean> {
  const pass = await openEvent(String(id), String(password));
  if (pass) (await cookies()).set({ name: passName(String(id)), value: pass, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 86_400 });
  return !!pass;
}

export async function useCodeAction(id: string, code: string) {
  const found = await findCode(String(id), String(code).slice(0, 60));
  if (!found || !(await hasPass(String(id), found.pass))) return undefined;
  return { promo: found.promo, ticketTypes: found.ticketTypes };
}

export async function answerAction(token: string, answers: unknown): Promise<{ error?: string }> {
  try {
    await answerQuestions(String(token), answers);
    return {};
  } catch (e) {
    if (e instanceof OrderError) return { error: e.message };
    console.error(e);
    return { error: FAILED };
  }
}

/** Holds the tickets and opens the payment. Every value is checked and priced again in placeOrder. */
export async function placeOrderAction(request: unknown): Promise<{ token: string } | { error: string }> {
  const provider = paymentProvider();
  if (provider === "off") return { error: "Online booking isn't open yet." };
  let token: string | undefined;
  try {
    const { eventId, ...rest } = Object(request) as { eventId?: unknown };
    const order = await placeOrder(rest, provider, (await cookies()).get(passName(String(eventId)))?.value);
    token = order.token;
    if (order.total === 0) return { token }; // booked already
    await setProviderOrder(order.id, await openPayment(provider, order));
    return { token };
  } catch (e) {
    if (e instanceof OrderError) return { error: e.message };
    console.error(e);
    if (token) await cancelOrder(token).catch(console.error); // no payment could be opened: free the places
    return { error: FAILED };
  }
}

export async function cancelOrderAction(token: string) {
  await cancelOrder(String(token));
}

/** The pretend payment. Refused whenever real payments, or production, are on. */
export async function payTestAction(token: string) {
  if (paymentProvider() !== "test") throw new Error("Test payments are off");
  const order = await getOrder(String(token));
  if (order?.provider !== "test" || !order.providerOrderId) return;
  await confirmPayment({ provider: "test", providerOrderId: order.providerOrderId, paymentId: `testpay_${order.id}`, amount: order.total });
}

/** After Razorpay's window. If this fails, its webhook still confirms the order. */
export async function confirmRazorpayAction(orderId: string, paymentId: string, signature: string) {
  await confirmFromBrowser(String(orderId), String(paymentId), String(signature));
}
