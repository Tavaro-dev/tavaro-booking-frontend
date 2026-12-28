"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Answer, asked } from "@tavaro/core/offer";
import { answerAction, askRefundAction } from "@/app/actions";
import { Questions, readQuestions } from "./Questions";
import styles from "./ticket-booking.module.css";

/** Asking for the money back, for as long as the event allows it. The team decides, and their answer shows here too. */
export function RefundRequest({ token, state, email }: { token: string; state: "" | "asked" | "declined"; email: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const send = async (form: FormData) => {
    setBusy(true);
    const said = await askRefundAction(token, String(form.get("note") ?? "")).catch(() => ({ error: "We couldn't reach the server. Please try again." }));
    setError(said.error ?? "");
    setBusy(false);
    router.refresh();
  };
  if (state) {
    return (
      <p className={`no-print ${styles.note}`} role="status">
        {state === "asked" ? `You asked for a refund. We'll write to ${email} when it's decided. Until then your tickets still work.` : "You asked for a refund, but we can't refund this booking. Your tickets still work."}
      </p>
    );
  }
  return (
    <details className={`no-print ${styles.refund}`}>
      <summary>Ask for a refund</summary>
      <form
        action={send} // for a click before the page is ready: without it the browser puts what was typed in the address
        onSubmit={(e) => { e.preventDefault(); void send(new FormData(e.currentTarget)); }}
      >
        <label className="field"><span>Why can&apos;t you come? (optional)</span><textarea name="note" rows={3} maxLength={500} /></label>
        <p className={styles.note}>We look at every request ourselves. Your tickets work until we&apos;ve decided.</p>
        {error && <div className="checkout-error" role="alert"><p>{error}</p></div>}
        <button type="submit" className="btn" disabled={busy}>{busy ? "Sending..." : "Send my request"}</button>
      </form>
    </details>
  );
}

/** What the organizer asks once the tickets are booked. */
export function AfterBooking({ token, list, given, note }: { token: string; list: ReturnType<typeof asked>; given: Answer[]; note: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ error?: string }>();
  const send = async (form: FormData) => {
    const answers = readQuestions(list, form);
    setBusy(true);
    setSaid(await answerAction(token, answers).catch(() => ({ error: "We couldn't reach the server. Please try again." })));
    setBusy(false);
    router.refresh();
  };
  return (
    <form
      className="no-print"
      action={send} // for a click before the page is ready: without it the browser puts what was typed in the address
      onSubmit={(e) => { e.preventDefault(); void send(new FormData(e.currentTarget)); }}
    >
      <h2 className="display-3">A few questions about your visit</h2>
      {note && <p className="order-summary-muted">{note}</p>}
      <Questions list={list} given={given} />
      {said?.error && <div className="checkout-error" role="alert"><p>{said.error}</p></div>}
      {said && !said.error && <p role="status">Thank you. Your answers are saved.</p>}
      <div className="step-actions"><button type="submit" className="btn solid" disabled={busy}>{busy ? "Saving..." : "Send answers"}</button></div>
    </form>
  );
}
