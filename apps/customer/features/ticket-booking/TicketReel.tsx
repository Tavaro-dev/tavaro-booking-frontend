"use client";

import { useRef, useState, type ReactNode } from "react";
import styles from "./ticket-booking.module.css";

/** One ticket at a time, so the gate sees a single QR code: swipe, or use the buttons. Print still gets them all. */
export function TicketReel({ count, children }: { count: number; children: ReactNode }) {
  const reel = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  if (count < 2) return <div className={styles["ticket-list"]}>{children}</div>;

  // From the start of one ticket to the start of the next.
  const stride = () => { const [a, b] = reel.current!.children as unknown as HTMLElement[]; return b.offsetLeft - a.offsetLeft; };
  const go = (to: number) => reel.current!.scrollTo({ left: to * stride() });
  return (
    <>
      <div ref={reel} className={`${styles["ticket-list"]} ${styles.reel}`} role="region" aria-label="Your tickets" tabIndex={0} onScroll={() => setAt(Math.round(reel.current!.scrollLeft / stride()))}>{children}</div>
      <div className={`no-print ${styles.turn}`}>
        <button type="button" className="btn sm" disabled={at === 0} onClick={() => go(at - 1)}>Previous</button>
        <p aria-live="polite">{at + 1} of {count}</p>
        <button type="button" className="btn sm" disabled={at === count - 1} onClick={() => go(at + 1)}>Next ticket</button>
      </div>
    </>
  );
}
