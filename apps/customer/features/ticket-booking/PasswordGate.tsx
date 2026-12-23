"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { openEventAction } from "@/app/actions";
import styles from "./ticket-booking.module.css";

export function PasswordGate({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const open = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const typed = String(new FormData(e.currentTarget).get("password"));
    setBusy(true);
    setError(await openEventAction(id, typed).then((ok) => (ok ? "" : "That password isn't right. Check it with whoever invited you."), () => "We couldn't reach the server. Please try again."));
    setBusy(false);
    router.refresh();
  };
  return (
    <form onSubmit={open} className={styles.gate}>
      <h1 className="display-2 step-title">This event is private</h1>
      <p className="lede step-lede">Enter the password from your invitation to see it and book.</p>
      <div className="field"><label htmlFor="event-password">Event password</label><input id="event-password" name="password" type="password" required maxLength={60} autoComplete="off" /></div>
      {error && <div className="checkout-error" role="alert"><p>{error}</p></div>}
      <div className="step-actions"><button type="submit" className="btn solid" disabled={busy}>{busy ? "Checking..." : "Open Event"}</button></div>
    </form>
  );
}
