"use server";

import { cancelOrder, confirmPayment, getOrder, OrderError, placeOrder, setProviderOrder } from "@tavaro/core/orders";
import { confirmFromBrowser, openPayment, paymentProvider } from "@tavaro/core/payments";

const FAILED = "Something went wrong on our side. Please try again.";

/** Holds the tickets and opens the payment. Every value is checked and priced again in placeOrder. */
export async function placeOrderAction(request: unknown): Promise<{ token: string } | { error: string }> {
  const provider = paymentProvider();
  if (provider === "off") return { error: "Online booking isn't open yet." };
  let token: string | undefined;
  try {
    const order = await placeOrder(request, provider);
    token = order.token;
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
