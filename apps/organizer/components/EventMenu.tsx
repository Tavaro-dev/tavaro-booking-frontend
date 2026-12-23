"use client";

import Link from "next/link";
import { GUESTS_READY } from "@tavaro/core/rules";
import { useState, type ReactNode } from "react";
import type { Step } from "@/lib/publish";
import styles from "./builder.module.css";

type Item = [label: string, step: Step, tab: string];
const TICKETS: Item[] = [["Promotions", "tickets", "promotions"], ["Held tickets", "tickets", "holds"], ["Ticket settings", "tickets", "settings"]];
const ORDERS: Item[] = [["Order form", "form", ""], ["Confirmation", "confirmation", ""], ["Ticket changes", "changes", ""], ["Waitlist", "waitlist", ""]];
const MONEY: Item[] = [["Payments and payouts", "payments", ""], ["Offline payments", "offline", ""], ["Tax settings", "tax", ""], ["Refund policy", "publish", "refunds"]];
const GUESTS: Item[] = [["Bookings", "guests", "bookings"], ["Offline bookings", "offline", "bookings"], ["Add a guest", "guests", "add"], ["Guest lists", "guests", "lists"], ["Emails to guests", "guests", "emails"], ["Attendee list", "guests", "attendees"], ["Check-in", "guests", "checkin"]];

const REPORTS: Item[] = [["Event reports", "reports", ""], ["Analytics", "reports", "analytics"]];

/** Everything for one event. Only pages that work are listed: add new ones here. On phones it folds away, but a draft keeps its three steps in view. */
export function EventMenu({ live, site, tickets, step, tab, onGo, onPreview, children }: { live: boolean; /** Its id in the booking system, where its real bookings are. */ site: string; tickets: boolean; step: Step; tab: string; onGo: (step: Step, tab?: string) => void; onPreview: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const on = ([, to, at]: Item) => step === to && (tab === at || (at === "" && ![...GUESTS, ...REPORTS].some((g) => g[1] === step && g[2] === tab)));
  const item = (x: Item) => <li key={x[0]}><button type="button" className={styles.item} aria-current={on(x) ? "page" : undefined} onClick={() => onGo(x[1], x[2])}>{x[0]}</button></li>;
  // One group open at a time. The key opens the group you go to and closes the one you leave.
  const group = (title: string, items: Item[]) => { const here = items.some(on); return <details key={`${title} ${here}`} name="event-menu" open={here}><summary>{title}</summary><ul>{items.map(item)}</ul></details>; };
  const fold = <button type="button" className={`btn outline sm ${styles.fold}`} aria-expanded={open} aria-controls="event-menu" onClick={() => setOpen(!open)}>{open ? "Close menu" : live ? "Event menu" : "More settings"}</button>;
  return (
    <>
      {live && fold}
      {/* Choosing anything inside closes it, so the page is what you see next. */}
      <div id="event-menu" className={styles.menu} data-live={live ? "" : undefined} data-open={open ? "" : undefined} onClick={(e) => { if ((e.target as HTMLElement).closest("button")) setOpen(false); }}>
        {children}
        {tickets && (
          <nav aria-label="Event pages">
            {live && !site && <ul>{item(["Dashboard", "dashboard", ""])}</ul>}
            {site && <ul>{[["Dashboard", ""], ["Bookings", "/bookings"], ...(GUESTS_READY ? [["Guest lists", "/guest-lists"]] : [])].map(([label, at]) => <li key={label}><Link className={`${styles.item} ${styles.out}`} href={`/events/${site}${at}`}>{label}</Link></li>)}</ul>}
            {group("Tickets", TICKETS)}
            {group("Order options", ORDERS)}
            {group("Money", MONEY)}
            {live && !site && group("Guests", GUESTS)}
            {live && !site && group("Reports", REPORTS)}
            <ul><li><button type="button" className={styles.item} onClick={onPreview}>Preview event page</button></li></ul>
          </nav>
        )}
      </div>
      {!live && tickets && fold}
    </>
  );
}
