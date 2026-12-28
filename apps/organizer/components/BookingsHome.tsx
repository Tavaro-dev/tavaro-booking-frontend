"use client";

import Link from "next/link";
import { useState } from "react";
import type { EventSummary } from "@tavaro/core/organizer";
import admin from "@tavaro/ui/admin.module.css";
import type { Shown } from "@/lib/bookings-page";
import { Bookings } from "./Bookings";
import { AddBooking, type Shop } from "./PhoneBookings";
import { Box } from "./Popup";
import { useAsk } from "./useAsk";
import ui from "./ui.module.css";
import site from "./site.module.css";
import styles from "./bookings.module.css";

export type BookingEvent = Pick<EventSummary, "id" | "title" | "status"> & { /** Someone can still be booked on it. */ open: boolean };

/** Every booking, or those of the event picked beside the heading. `shop` is what can be booked for that event. */
export function BookingsHome({ events, id, shop, add, ...shown }: Shown & { events: BookingEvent[]; id: string; shop?: Shop; add: boolean }) {
  const { ask } = useAsk();
  const [adding, setAdding] = useState(add);
  const open = events.filter((e) => e.open);
  const pick = (event: string, more = {}) => ask({ event, at: "", ...more });
  const close = () => { setAdding(false); if (add) ask({ add: "" }); };
  const options = (list: BookingEvent[]) => list.map((e) => <option key={e.id} value={e.id}>{e.title}</option>);
  if (!events.length) return (
    <>
      <div className={admin.head}><h1 className="display-3">Bookings</h1></div>
      <section className={ui.blank}>
        <h2>No events yet</h2>
        <p>Publish an event, then come back here to see who booked.</p>
        <Link href="/events/build?template=blank" className="btn solid sm">Create event</Link>
      </section>
    </>
  );
  return (
    <div className={`${site.page} ${ui.main}`}>
      <div className={ui.topbar}>
        <div className={styles.pick}>
          <h1 className="display-3">Bookings</h1>
          <div className={ui.filters}>
            <select aria-label="Event" value={id} onChange={(e) => pick(e.target.value)}>
              <option value="">All events</option>
              {open.length > 0 && <optgroup label="On sale">{options(open)}</optgroup>}
              {open.length < events.length && <optgroup label="Other events">{options(events.filter((e) => !e.open))}</optgroup>}
            </select>
            {id && <Link href={`/events/${id}`} className={ui.link}>Open event</Link>}
          </div>
        </div>
        {(id ? shop : open.length > 0) && <button type="button" className="btn solid sm" onClick={() => setAdding(true)}>Add booking</button>}
      </div>
      <Bookings {...shown} event={id || undefined} />
      {adding && shop && <AddBooking {...shop} onClose={close} />}
      {adding && !id && (
        <Box title="Which event is it for?" onClose={close}>
          <ul className={styles.which}>{open.map((e) => <li key={e.id}><button type="button" onClick={() => pick(e.id, { add: "1", status: "", q: "" })}>{e.title}</button></li>)}</ul>
        </Box>
      )}
    </div>
  );
}
