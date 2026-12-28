/** Payment mode comes from booking-backend. Secrets stay there. */
import { api } from "./api.ts";
import type { Provider } from "./orders.ts";

export async function paymentProvider(): Promise<Provider | "off"> {
  try {
    const status = await api<{ paymentsOpen: boolean; provider: Provider | "off" }>("/store/status");
    return status.paymentsOpen ? status.provider : "off";
  } catch {
    return process.env.NODE_ENV === "production" ? "off" : "test";
  }
}
