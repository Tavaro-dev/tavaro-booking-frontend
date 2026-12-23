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

export async function openPayment(_provider: Provider, _order: { id: string; code: string; total: number }): Promise<string> {
  return "";
}

export async function confirmFromBrowser(_providerOrderId: string, _paymentId: string, _signature: string) {
  return undefined;
}

export async function handleWebhook(_rawBody: string, _signature: string): Promise<boolean> {
  return false;
}
