"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { cancelOrderAction, confirmRazorpayAction, payTestAction } from "@/app/actions";
import { formatInr } from "@tavaro/ui/format";
import styles from "./ticket-booking.module.css";

type RazorpayResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
declare global {
  interface Window {
    Razorpay?: new (options: object) => { open: () => void };
  }
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Razorpay did not load"));
    document.head.append(script);
  });
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export function PaymentPanel({
  token,
  eventId,
  title,
  total,
  holdExpiresAt,
  buyer,
  razorpay,
}: {
  token: string;
  eventId: string;
  title: string;
  total: number;
  holdExpiresAt: string;
  buyer: { name: string; email: string; phone: string };
  razorpay: { key: string; orderId: string } | null; // null: the pretend payment
}) {
  const router = useRouter();
  const [left, setLeft] = useState<number | null>(null); // set in the browser: the server's clock would not match
  const [state, setState] = useState<"ready" | "busy" | "confirming">("ready");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((Date.parse(holdExpiresAt) - Date.now()) / 1000));
      setLeft(seconds);
      if (seconds === 0) router.refresh(); // the server decides whether it has really run out
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [holdExpiresAt, router]);

  // Paid, but not confirmed yet: Razorpay's webhook will do it, so keep looking.
  useEffect(() => {
    if (state !== "confirming") return;
    const timer = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(timer);
  }, [state, router]);

  const pay = async () => {
    setError(null);
    setState("busy");
    try {
      if (!razorpay) {
        await payTestAction(token);
        router.refresh();
        return;
      }
      await loadRazorpay();
      new window.Razorpay!({
        key: razorpay.key,
        order_id: razorpay.orderId,
        amount: total,
        currency: "INR",
        name: "Tavaro",
        description: title,
        prefill: { name: buyer.name, email: buyer.email, contact: buyer.phone },
        theme: { color: "#9c7c3e" },
        modal: { ondismiss: () => setState("ready") },
        handler: (r: RazorpayResult) => {
          setState("confirming");
          confirmRazorpayAction(token, r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature)
            .catch(() => {}) // the webhook still confirms it
            .finally(() => router.refresh());
        },
      }).open();
    } catch {
      setError("Payment didn't start. Nothing has been charged. Please try again.");
      setState("ready");
    }
  };

  const change = async () => {
    setState("busy");
    try {
      await cancelOrderAction(token);
      router.push(`/events/${eventId}`);
    } catch {
      setError("We couldn't reach the server. Please try again.");
      setState("ready");
    }
  };

  return (
    <div>
      <p className="eyebrow">Step 4</p>
      <h1 className="display-2 step-title">Payment</h1>
      <p className="lede step-lede">
        {left === null ? (
          "Your tickets are held for you."
        ) : (
          <>
            Your tickets are held for <strong className={styles.hold}>{clock(left)}</strong>.
          </>
        )}
      </p>
      <p className={styles["checkout-demo-notice"]}>
        {razorpay
          ? "You'll pay in Razorpay's secure window, by UPI, card or netbanking. Tavaro never sees your card or bank details."
          : "Test payment: no money is taken and no card, UPI or bank details are asked for."}
      </p>

      {state === "confirming" && <p role="status">Confirming your payment. Please keep this page open...</p>}
      {error && (
        <div className="checkout-error" role="alert">
          <p>{error}</p>
        </div>
      )}

      <div className="step-actions">
        <button type="button" className="btn" onClick={change} disabled={state !== "ready"}>
          Change Tickets
        </button>
        <button type="button" className="btn solid" onClick={pay} disabled={state !== "ready"}>
          {state === "ready" ? `Pay ${formatInr(total)}` : "Processing..."}
        </button>
      </div>
    </div>
  );
}

export function PrintButton() {
  return (
    <button type="button" className="btn solid" onClick={() => window.print()}>
      Print or Save as PDF
    </button>
  );
}
