"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Answer, asked } from "@tavaro/core/offer";
import { answerAction } from "@/app/actions";
import { Questions, readQuestions } from "./Questions";

/** What the organizer asks once the tickets are booked. */
export function AfterBooking({ token, list, given, note }: { token: string; list: ReturnType<typeof asked>; given: Answer[]; note: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ error?: string }>();
  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const answers = readQuestions(list, new FormData(e.currentTarget));
    setBusy(true);
    setSaid(await answerAction(token, answers).catch(() => ({ error: "We couldn't reach the server. Please try again." })));
    setBusy(false);
    router.refresh();
  };
  return (
    <form onSubmit={send} className="no-print">
      <h2 className="display-3">A few questions about your visit</h2>
      {note && <p className="order-summary-muted">{note}</p>}
      <Questions list={list} given={given} />
      {said?.error && <div className="checkout-error" role="alert"><p>{said.error}</p></div>}
      {said && !said.error && <p role="status">Thank you. Your answers are saved.</p>}
      <div className="step-actions"><button type="submit" className="btn solid" disabled={busy}>{busy ? "Saving..." : "Send Answers"}</button></div>
    </form>
  );
}
