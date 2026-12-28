"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { openEventAction } from "@/app/actions";
import styles from "./ticket-booking.module.css";

export function PasswordGate({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = async (form: FormData) => {
    const typed = String(form.get("password"));
    setBusy(true);
    setError(await openEventAction(id, typed).catch(() => "We couldn't reach the server. Please try again."));
    setBusy(false);
    router.refresh();
  };
  return (
    <form
      className={styles.gate}
      action={open} // for a click before the page is ready: without it the browser puts what was typed in the address
      onSubmit={(e) => { e.preventDefault(); void open(new FormData(e.currentTarget)); }}
    >
      <h1 className="display-2 step-title">This event is private</h1>
      <p className="lede step-lede">Enter the password from your invitation to see it and book.</p>
      <div className="field"><label htmlFor="event-password">Event password</label><input id="event-password" name="password" type="password" required maxLength={60} autoComplete="off" /></div>
      {error && <div className="checkout-error" role="alert"><p>{error}</p></div>}
      <div className="step-actions"><button type="submit" className="btn solid" disabled={busy}>{busy ? "Checking..." : "Open event"}</button></div>
    </form>
  );
}
