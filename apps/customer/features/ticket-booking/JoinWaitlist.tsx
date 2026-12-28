import { useId, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { Settings } from "@tavaro/core/offer";
import { PHONE_PATTERN, TEXT_PATTERN, type Slot, type TicketType } from "@tavaro/core/rules";
import { joinWaitlistAction } from "@/app/actions";
import styles from "./ticket-booking.module.css";

/** Leaves a name for a sold-out ticket. */
export function JoinWaitlist({ eventId, slot, type, rules }: { eventId: string; slot: Slot; type: TicketType; rules: Settings["waitlist"] }) {
  const router = useRouter();
  const uid = useId();
  const [state, setState] = useState<"" | "open" | "busy" | "joined">("");
  const [error, setError] = useState("");
  const join = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const typed = Object.fromEntries(new FormData(e.currentTarget));
    setState("busy");
    const wrong = await joinWaitlistAction(eventId, { ...typed, slotId: slot.id, ticketTypeId: type.id }).catch(() => "We couldn't reach the server. Please check your connection and try again.");
    setError(wrong);
    setState(wrong ? "open" : "joined");
    if (wrong) router.refresh(); // it may be on sale again
  };
  if (state === "joined") return <p className={styles.wait} role="status">{rules.joined || "You're on the waitlist. If a place opens up, we'll email you a link to book it."}</p>;
  if (!state) return <form className={styles.wait} action={() => setState("open")}><button type="submit" className="btn sm" aria-label={`Join the waitlist for ${type.name}`}>Join the waitlist</button></form>;
  return (
    <form className={styles.wait} onSubmit={join} aria-label={`Waitlist for ${type.name}`}>
      <div className="field"><label htmlFor={`${uid}n`}>Full name</label><input id={`${uid}n`} name="name" required maxLength={100} pattern={TEXT_PATTERN} title="Enter your name." autoComplete="name" autoFocus /></div>
      <div className="field"><label htmlFor={`${uid}e`}>Email</label><input id={`${uid}e`} name="email" type="email" required maxLength={100} autoComplete="email" /></div>
      {rules.phone && <div className="field"><label htmlFor={`${uid}p`}>Phone</label><input id={`${uid}p`} name="phone" type="tel" required maxLength={20} pattern={PHONE_PATTERN} title="Enter a valid phone number." autoComplete="tel" /></div>}
      {rules.each > 1 && <div className="field"><label htmlFor={`${uid}c`}>How many</label><select id={`${uid}c`} name="count">{Array.from({ length: rules.each }, (_, i) => <option key={i}>{i + 1}</option>)}</select></div>}
      {error && <p role="alert">{error}</p>}
      <div><button type="submit" className="btn solid sm" disabled={state === "busy"}>{state === "busy" ? "Joining..." : "Join the waitlist"}</button> <button type="button" className="cart-remove" onClick={() => setState("")}>Not now</button></div>
    </form>
  );
}
