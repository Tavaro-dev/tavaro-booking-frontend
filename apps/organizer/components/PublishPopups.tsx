import Link from "next/link";
import { notYet } from "@/lib/connect";
import { whenText } from "@/lib/dates";
import type { Draft } from "@/lib/draft";
import * as P from "@/lib/publish";
import * as T from "@/lib/tickets";
import { Box } from "./Popup";
import builder from "./builder.module.css";
import styles from "./publish.module.css";

const bookingSite = process.env.NEXT_PUBLIC_BOOKING_URL || (process.env.NODE_ENV === "production" ? "https://tickets.tavaro.in" : "http://localhost:3001");
export const ACCESS = { public: "Anyone can find it", link: "Only people with the link", password: "Only people with the password" };

/** Asked before anything goes out: what guests will see, and what they won't get yet. */
export function ConfirmPublish({ d, now, seats, by, sent, busy, error, onPublish, onClose }: { d: Draft; now: string; /** The price and how many people. */ seats: string; /** The last moment to ask for a refund. */ by: string; sent: boolean; busy: boolean; error: string; onPublish: () => void; onClose: () => void }) {
  const p = d.pub;
  const left = notYet(d);
  return (
    <Box title={sent ? "Send these changes?" : p.when === "later" ? "Schedule this event?" : "Publish this event?"} onClose={onClose}>
      <dl className={builder.pfacts}>
        <div><dt>Event</dt><dd>{d.title}, {whenText(d, now)}</dd></div>
        <div><dt>Goes live</dt><dd>{p.when === "later" && p.at > now ? T.showTime(p.at) : "Right away"}</dd></div>
        <div><dt>Seen by</dt><dd>{ACCESS[p.access]}</dd></div>
        <div><dt>Tickets</dt><dd>{seats}</dd></div>
        {P.takesMoney(d) && <div><dt>Refunds</dt><dd>{p.refunds === "no" ? "Not allowed" : by ? `Until ${T.showTime(by)}` : "Allowed"}</dd></div>}
      </dl>
      {p.site && <p>This replaces the details, dates and tickets guests see, including anything changed on the event&apos;s own page.</p>}
      {left.length > 0 && <div className={styles.left}><p>Guests won&apos;t get these yet:</p><ul>{left.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {error && <p className={styles.wrong} role="alert">{error}</p>}
      <button type="button" className="btn solid sm" onClick={onPublish} disabled={busy}>{busy ? "Sending…" : sent ? "Send changes" : p.when === "later" ? "Schedule event" : "Publish now"}</button>
    </Box>
  );
}

/** It worked. */
export function Published({ d, scheduled, onClose }: { d: Draft; scheduled: boolean; onClose: () => void }) {
  const p = d.pub;
  return (
    <Box title={scheduled ? "Successfully scheduled" : "Successfully created"} mark cheer onClose={onClose}>
      <p className={styles.cheer}>{d.title.trim() || "Your event"} is ready.</p>
      <p>{scheduled ? `Guests can see and book it from ${T.showTime(p.liveAt)}.` : p.access === "public" ? "It is on the booking pages now, and guests can book it. The Tavaro site shows it within a minute." : "Only people with the link can find it. Send them the address below."}</p>
      {p.access !== "public" && <p className={styles.link}>{bookingSite}/events/{p.site}</p>}
      <Link className="btn solid sm" href={`/events/${p.site}`}>Open event</Link>
    </Box>
  );
}
