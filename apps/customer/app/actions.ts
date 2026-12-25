"use server";

import { cookies } from "next/headers";
import { hasPass, passName } from "@/lib/pass";
import { openEvent } from "@tavaro/core/access";
import { getEvents, useCode as findCode } from "@tavaro/core/events";
import { answerQuestions, BusyError, cancelOrder, getOrder, OrderError, payTest, placeOrder, verifyPay } from "@tavaro/core/orders";
import { paymentProvider } from "@tavaro/core/payments";

const FAILED = "Something went wrong on our side. Please try again.";

/** Opens a password event in this browser. Gives back what went wrong, or nothing. */
export async function openEventAction(id: string, password: string): Promise<string> {
  let pass: string | undefined;
  try {
    pass = await openEvent(String(id), String(password));
  } catch (e) {
    if (e instanceof BusyError) return e.message;
    throw e;
  }
  if (pass) (await cookies()).set({ name: passName(String(id)), value: pass, httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 30 * 86_400 });
  return pass ? "" : "That password isn't right. Check it with whoever invited you.";
}

export async function useCodeAction(id: string, code: string) {
  const found = await findCode(String(id), String(code).slice(0, 60));
  const event = (await getEvents(String(id))).at(0);
  if (!found || !event || !(await hasPass(String(id), event.locked))) return undefined;
  return { promo: found.promo, ticketTypes: found.ticketTypes };
}

export async function answerAction(token: string, answers: unknown): Promise<{ error?: string }> {
  try {
    await answerQuestions(String(token), answers);
    return {};
  } catch (e) {
    if (e instanceof OrderError || e instanceof BusyError) return { error: e.message };
    console.error(e);
    return { error: FAILED };
  }
}

/** Holds the tickets and opens the payment. Every value is checked and priced again on booking-backend. */
export async function placeOrderAction(request: unknown): Promise<{ token: string } | { error: string }> {
  const provider = await paymentProvider();
  if (provider === "off") return { error: "Online booking isn't open yet." };
  let token: string | undefined;
  try {
    const { eventId, ...rest } = Object(request) as { eventId?: unknown };
    const order = await placeOrder(rest, provider, (await cookies()).get(passName(String(eventId)))?.value);
    token = order.token;
    return { token };
  } catch (e) {
    if (e instanceof OrderError || e instanceof BusyError) return { error: e.message };
    console.error(e);
    if (token) await cancelOrder(token).catch(console.error);
    return { error: FAILED };
  }
}

export async function cancelOrderAction(token: string) {
  return (await cancelOrder(String(token))).status;
}

/** The pretend payment. Refused whenever real payments, or production, are on. */
export async function payTestAction(token: string) {
  if ((await paymentProvider()) !== "test") throw new Error("Test payments are off");
  const order = await getOrder(String(token));
  if (order?.provider !== "test") return;
  await payTest(String(token));
}

/** After Razorpay's window. "pending" means Razorpay says it failed. If this throws, its webhook still confirms the order. */
export async function confirmRazorpayAction(token: string, orderId: string, paymentId: string, signature: string) {
  return (await verifyPay(String(token), String(orderId), String(paymentId), String(signature))).status;
}
