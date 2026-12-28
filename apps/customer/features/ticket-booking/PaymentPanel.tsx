"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cancelOrderAction, confirmRazorpayAction, payTestAction, takeFreeAction } from "@/app/actions";
import { formatInr } from "@tavaro/ui/format";
import { sure } from "@tavaro/ui/sure";
import { CONTACT } from "@/lib/site";
import { dropDraft } from "./draft";
import styles from "./ticket-booking.module.css";

type RazorpayResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
declare global {
  interface Window {
    Razorpay?: new (options: object) => { open: () => void; on: (event: "payment.failed", then: (r: { error?: { description?: string } }) => void) => void };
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

const secondsTo = (at: string) => Math.max(0, Math.ceil((Date.parse(at) - Date.now()) / 1000));

// Remembers in this tab that a payment was started, so its success is announced once and not on every later visit.
const PAYING = "tavaro:paying";
const remember = (code: string) => { try { sessionStorage.setItem(PAYING, code); } catch {} };
const wasPaying = (code: string) => {
  try {
    if (sessionStorage.getItem(PAYING) !== code) return false;
    sessionStorage.removeItem(PAYING);
    return true;
  } catch { return false; }
};

const CLOSED = "You closed the payment window before paying. Your tickets are still held for you.";
const REFUSED = "Your bank or UPI app didn't approve it.";
const RETURNED = "Your tickets are still held for you. If any money was taken, it goes back to your account by itself.";
const IF_TAKEN = "If money has already left your account, don't pay again. This page updates by itself when the payment reaches us.";

export function PaymentPanel({
  token,
  code,
  eventId,
  title,
  total,
  holdExpiresAt,
  buyer,
  razorpay,
}: {
  token: string;
  code: string;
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
  const [slow, setSlow] = useState(false);
  const [problem, setProblem] = useState<{ title: string; text: string; more?: string } | null>(null); // stays on the page after its pop-up
  const [tried, setTried] = useState(false);

  useEffect(() => {
    const tick = () => {
      const seconds = secondsTo(holdExpiresAt);
      setLeft(seconds);
      if (seconds === 0) router.refresh(); // the server decides whether it has really run out
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [holdExpiresAt, router]);

  // A payment can still arrive after Razorpay's window has gone (a UPI app is slow, or its webhook confirms it), so keep looking.
  const looking = tried || state === "confirming";
  useEffect(() => {
    if (!looking) return;
    const timer = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(timer);
  }, [looking, router]);

  useEffect(() => {
    if (state !== "confirming") return;
    const timer = setTimeout(() => setSlow(true), 45_000);
    return () => clearTimeout(timer);
  }, [state]);

  // The order moved on (paid, or run out) while a pop-up was asking about it.
  useEffect(() => () => document.querySelectorAll("dialog[open]").forEach((d) => (d as HTMLDialogElement).close()), []);

  const notPaid = async (title: string, text: string, more: string) => {
    setState("ready");
    setTried(true);
    router.refresh();
    if (secondsTo(holdExpiresAt) === 0) return; // the page itself says the tickets were released
    setProblem({ title, text, more });
    if (await sure(`${title}\n${text}\n${more}`, "Try again")) await pay();
  };

  const pay = async () => {
    setProblem(null);
    setState("busy");
    remember(code);
    try {
      if (!total) {
        await takeFreeAction(token);
        router.refresh();
        return;
      }
      if (!razorpay) {
        await payTestAction(token);
        router.refresh();
        return;
      }
      await loadRazorpay();
      let failure = "";
      const box = new window.Razorpay!({
        key: razorpay.key,
        order_id: razorpay.orderId, // trying again uses the same order, which Razorpay lets be paid only once
        amount: total,
        currency: "INR",
        name: "Tavaro",
        description: title,
        prefill: { name: buyer.name, email: buyer.email, contact: buyer.phone },
        theme: { color: "#671c33" },
        timeout: Math.max(1, secondsTo(holdExpiresAt)), // closes when the hold ends
        modal: {
          confirm_close: true,
          ondismiss: () => (failure ? notPaid("Your payment didn't go through", failure, RETURNED) : notPaid("Payment not finished", CLOSED, IF_TAKEN)),
        },
        handler: async (r: RazorpayResult) => {
          setState("confirming");
          const status = await confirmRazorpayAction(token, r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature).catch(() => undefined); // the webhook still confirms it
          if (status === "pending") await notPaid("Your payment didn't go through", REFUSED, RETURNED);
          else router.refresh();
        },
      });
      // Razorpay offers another try in its own window, so only speak once that is closed.
      box.on("payment.failed", (r) => { failure = r.error?.description || REFUSED; });
      box.open();
    } catch {
      setProblem(total ? { title: "Payment didn't start", text: "Nothing has been charged. Check your connection and try again." } : { title: "Your tickets aren't booked yet", text: "We couldn't reach the server. Please try again." });
      setState("ready");
    }
  };

  const change = async () => {
    if (!(await sure("Change your tickets?\nYour choices and details stay filled in. We stop holding these tickets until you continue to payment again.", "Change tickets"))) return;
    setState("busy");
    try {
      if ((await cancelOrderAction(token)) === "cancelled") router.push(`/events/${eventId}`);
      else router.refresh(); // it was paid for just before
    } catch {
      setProblem({ title: "Your tickets weren't changed", text: "We couldn't reach the server. Please try again." });
      setState("ready");
    }
  };

  if (state === "confirming") {
    return (
      <div role="status">
        <h1 className={`display-2 ${styles.title}`}>Confirming your payment</h1>
        <p className="lede step-lede">Keep this page open. Your tickets appear here as soon as your payment is confirmed.</p>
        {slow && (
          <p className={styles.note}>
            This is taking longer than usual. You don&apos;t need to pay again. If nothing changes in a few minutes, contact us on {CONTACT.phone} or {CONTACT.email} with booking reference <strong>{code}</strong>.
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      <h1 className={`display-2 ${styles.title}`}>{total ? "Pay for your tickets" : "Book your tickets"}</h1>

      <div className={styles.held} data-soon={(left !== null && left < 120) || undefined}>
        <p>We&apos;re holding your tickets. {total ? "Pay" : "Book them"} before the time runs out.</p>
        <strong className={styles.hold} role="timer">{left === null ? "–:––" : clock(left)}</strong>
      </div>

      {problem && (
        <div className="checkout-error" role="alert">
          <p><strong>{problem.title}</strong></p>
          <p>{problem.text}</p>
          {problem.more && <p>{problem.more}</p>}
        </div>
      )}

      <dl className={styles.facts}>
        <div><dt>Booked by</dt><dd>{buyer.name}</dd></div>
        <div><dt>Tickets go to</dt><dd>{buyer.email}</dd></div>
        <div><dt>Phone</dt><dd>{buyer.phone}</dd></div>
      </dl>

      <p className={styles.note}>
        {!total ? "There is nothing to pay. Your tickets are ready as soon as you book."
          : razorpay
          ? "You'll pay in Razorpay's secure window, by UPI, card or netbanking. Tavaro never sees your card or bank details."
          : "Test payment: no money is taken and no card, UPI or bank details are asked for."}
      </p>

      <div className={`step-actions ${styles.bar}`}>
        <button type="button" className="btn" onClick={change} disabled={state !== "ready"}>
          Change tickets
        </button>
        <button type="button" className="btn solid" onClick={pay} disabled={state !== "ready"}>
          {state !== "ready" ? "Processing..." : total ? `Pay ${formatInr(total)}` : "Book now"}
        </button>
      </div>
    </div>
  );
}

/** On a hold that ran out: someone may have paid in its last seconds, so look for two minutes. */
export function KeepLooking() {
  const router = useRouter();
  useEffect(() => {
    let looks = 0;
    const timer = setInterval(() => { if (++looks > 24) clearInterval(timer); else router.refresh(); }, 5000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

/** The pop-up after paying. */
export function PaidNote({ code, children }: { code: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    dropDraft(); // paid, so the next booking starts fresh
    if (!wasPaying(code)) return;
    const note = box.current;
    note?.showPopover();
    setTimeout(() => note?.hidePopover(), 10_000); // the page says the same, so nothing is lost
  }, [code]);
  return (
    <div ref={box} popover="manual" role="status" className={`no-print ${styles.paid}`}>
      <div>{children}</div>
      <button type="button" onClick={() => box.current?.hidePopover()}>Close</button>
    </div>
  );
}

export function PrintButton() {
  return (
    <button type="button" className="btn solid" onClick={() => window.print()}>
      Print or save as PDF
    </button>
  );
}
