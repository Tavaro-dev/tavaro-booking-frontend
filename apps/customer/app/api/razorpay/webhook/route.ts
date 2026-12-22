import { handleWebhook } from "@tavaro/core/payments";

/** Set in the Razorpay dashboard, for payment.captured. An error answers 500, so Razorpay tries again. */
export async function POST(request: Request) {
  const ok = await handleWebhook(await request.text(), request.headers.get("x-razorpay-signature") ?? "");
  return new Response(null, { status: ok ? 200 : 401 });
}
