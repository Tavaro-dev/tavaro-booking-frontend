"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { EventAdmin } from "@tavaro/core/organizer";
import { saveFormAction } from "@/app/actions";
import { formFrom, formOf } from "@/lib/connect";
import { EMPTY } from "@/lib/draft";
import { newTicket } from "@/lib/tickets";
import { OrderForm } from "./OrderForm";
import b from "./builder.module.css";
import page from "./page.module.css";

/** The builder's order form, for an event already in the booking system. Guests get the changes once they are sent. */
export function LiveOrderForm({ event }: { event: EventAdmin }) {
  const router = useRouter();
  const [form, setForm] = useState(() => formFrom(event.settings));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(() => JSON.stringify(formOf(form)));
  const now = JSON.stringify(formOf(form));
  const changed = now !== sent;
  useEffect(() => {
    if (!changed) return;
    const stop = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stop);
    return () => window.removeEventListener("beforeunload", stop);
  }, [changed]);

  // Questions point at a ticket by its key, not by its id here.
  const tickets = event.ticketTypes.map((t) => ({ ...newTicket("paid"), id: t.rules.key || t.id, name: t.name, hidden: t.rules.hidden }));
  const d = { ...EMPTY, title: event.title, setup: { ...EMPTY.setup, tickets }, options: { ...EMPTY.options, form } };
  const send = async () => {
    setBusy(true);
    const result = await saveFormAction(event.id, formOf(form)).catch(() => ({ error: "We couldn't reach the server. Please try again." }));
    setBusy(false);
    setError(result.error ?? "");
    if (!result.error) { setSent(now); router.refresh(); }
  };

  return (
    <>
      <OrderForm d={d} tab="" onTab={() => {}} onChange={(o) => { setForm(o.form); setError(""); }} />
      {event.slots.some((s) => s.sold > 0) && <p className={b.note}>People who already booked won&apos;t be asked anything set to before payment. Questions set to after payment show on their booking page too.</p>}
      <div className={page.foot} data-unsent={changed ? "" : undefined}>
        <p role="status"><strong>{error || (changed ? "Changes not sent" : "Guests see this form")}</strong>{changed ? "Guests still get the form as it was." : "Change anything above, then send it."}</p>
        <button type="button" className="btn solid sm" disabled={!changed || busy} onClick={send}>{busy ? "Sending…" : "Send changes"}</button>
      </div>
    </>
  );
}
