/** Guest checkout through booking-backend. The server prices every order. */
import { api, BusyError, OrderError } from "./api.ts";
import { AnswersSchema, type Answer, type Settings } from "./offer.ts";
import { OrderRequestSchema, type Buyer } from "./rules.ts";

export { BusyError, OrderError };

export type Provider = "test" | "razorpay" | "free";

export async function placeOrder(request: unknown, _provider: Provider, pass = ""): Promise<{ id: string; token: string; code: string; total: number }> {
  const parsed = OrderRequestSchema.safeParse(request);
  if (!parsed.success) throw new OrderError(parsed.error.issues[0]?.message ?? "Please check your booking and try again.");
  return api("/store/orders", {
    method: "POST",
    headers: pass ? { "x-event-pass": pass } : {},
    body: JSON.stringify(parsed.data),
  });
}

export async function answerQuestions(token: string, input: unknown) {
  const given = AnswersSchema.safeParse(input);
  if (!given.success) throw new OrderError("Please check your answers and try again.");
  await api("/store/orders/current/answers", {
    method: "POST",
    headers: { "x-order-token": token },
    body: JSON.stringify({ answers: given.data }),
  });
}

/** The order as it now stands: a payment can land just before the cancelling. */
export async function cancelOrder(token: string): Promise<OrderView> {
  return api("/store/orders/current/cancel", { method: "POST", headers: { "x-order-token": token } });
}

export type OrderView = {
  id: string;
  code: string;
  status: "pending" | "expired" | "paid" | "cancelled" | "refund_due" | "refunded";
  total: number;
  holdExpiresAt: string;
  provider: Provider;
  providerOrderId: string | null;
  buyer: Pick<Buyer, "name" | "email" | "phone">;
  event: { id: string; title: string; venue: string; duration?: string | null; imageSrc: string; imageAlt: string; startsAt: string; cancelled: boolean };
  items: { name: string; price: number; count: number }[];
  extras: { id: string; name: string; price: number; count: number }[];
  discount: number;
  fee: number;
  gst: number;
  tickets: { code: string; name: string; position: number }[];
  answers: Answer[];
  after: Pick<Settings, "link" | "done" | "formNote" | "refundDays" | "gstin" | "organizer"> & Partial<Pick<Settings, "gstMode">> & { notes: { name: string; note: string }[]; questions: { q: import("./offer.ts").Question; n: number; of: number }[]; canAnswer: boolean };
  /** Asking for the money back: `until` when it can be done, and how it stands once it was. */
  refund?: { until: string | null; state: "" | "asked" | "declined" };
  checkout?: { key: string; orderId: string } | null;
};

export async function getOrder(token: string): Promise<OrderView | undefined> {
  try {
    return await api<OrderView>("/store/orders/current", { headers: { "x-order-token": token } });
  } catch (error) {
    if (error instanceof OrderError) return undefined;
    throw error;
  }
}

/** The team is asked for the money back. They decide. */
export async function askRefund(token: string, note: string) {
  await api("/store/orders/current/refund", { method: "POST", headers: { "x-order-token": token }, body: JSON.stringify({ note }) });
}

/** Books the free tickets that were held for someone on the waitlist. */
export async function takeFree(token: string) {
  await api("/store/orders/current/take", { method: "POST", headers: { "x-order-token": token } });
}

export async function payTest(token: string) {
  await api("/store/orders/current/pay-test", { method: "POST", headers: { "x-order-token": token } });
}

export async function verifyPay(token: string, razorpay_order_id: string, razorpay_payment_id: string, razorpay_signature: string): Promise<OrderView> {
  return api("/store/orders/current/verify", {
    method: "POST",
    headers: { "x-order-token": token },
    body: JSON.stringify({ razorpay_order_id, razorpay_payment_id, razorpay_signature }),
  });
}
