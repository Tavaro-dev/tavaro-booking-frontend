"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { EventSummary } from "@tavaro/core/organizer";
import { formatInr } from "@tavaro/ui/format";
import admin from "@tavaro/ui/admin.module.css";
import type { Guest } from "@/lib/events";
import { showTime } from "@/lib/tickets";
import { Status } from "./bits";
import { GuestDetails } from "./GuestDetails";
import { usePages } from "./Pages";
import dash from "./dashboard.module.css";
import site from "./site.module.css";
import tix from "./tickets.module.css";

export type BookingEvent = Pick<EventSummary, "id" | "title" | "status">;

/** Pick an event first, then see its bookings in a table. */
export function BookingsHome({ events, event, list }: { events: BookingEvent[]; event?: BookingEvent; list: Guest[] }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Guest | null>(null);
  const { cut, first } = usePages();
  const look = q.trim().toLowerCase();
  const found = list.filter((x) => [x.code, x.name, x.email, x.phone, x.tickets].some((v) => (v ?? "").toLowerCase().includes(look)));
  const { from, to, pager } = cut(found.length, true);
  const shown = found.slice(from, to);

  return (
    <>
      <div className={admin.head}><h1 className="display-3">Bookings</h1></div>
      {!events.length ? (
        <section className={tix.blank}>
          <h2>No events yet</h2>
          <p>Publish an event, then come back here to see who booked.</p>
          <Link href="/events/build?template=blank" className="btn solid sm">Create event</Link>
        </section>
      ) : (
        <>
          <div className={site.tools}>
            <select aria-label="Event" value={event?.id ?? ""} onChange={(e) => router.push(e.target.value ? `/bookings?event=${encodeURIComponent(e.target.value)}` : "/bookings")}>
              <option value="">Choose an event</option>
              {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
            </select>
            {event && list.length > 0 && <input type="search" placeholder="Name, email or booking" aria-label="Search bookings" value={q} onChange={(e) => { setQ(e.target.value); first(); }} />}
            {event && list.length > 0 && <a href={`/events/${event.id}/bookings/export`} className={tix.link}>Download</a>}
            {event && <Link href={`/events/${event.id}/bookings`} className={tix.link}>Attendees</Link>}
            {event && <Link href={`/events/${event.id}?tab=answers`} className={tix.link}>Answers</Link>}
          </div>

          {!event ? (
            <section className={tix.blank}>
              <h2>Choose an event</h2>
              <p>Bookings are shown for one event at a time.</p>
            </section>
          ) : !list.length ? (
            <section className={tix.blank}>
              <h2>No bookings yet</h2>
              <p>Each guest for {event.title} shows up here as soon as they book.</p>
            </section>
          ) : !shown.length ? (
            <section className={tix.blank}>
              <h2>No booking matches that</h2>
              <p>Check the spelling, or show every booking again.</p>
              <button type="button" className="btn outline sm" onClick={() => setQ("")}>Show all bookings</button>
            </section>
          ) : (
            <>
              <div className={`${admin.panel} ${dash.flat} ${admin.scroll}`} data-rows="">
                <table className={`${admin.table} ${admin.stack}`}>
                  <thead><tr><th>Guest</th><th>Booking</th><th>Tickets</th><th className={admin.num}>Total</th><th>Status</th><th aria-label="Details" /></tr></thead>
                  <tbody>{shown.map((x) => (
                    <tr key={x.id}>
                      <td>{x.name}<small>{x.email}</small><small>{x.phone}</small></td>
                      <td data-label="Booking"><span>{x.code}<small>{showTime(x.paid)}</small></span></td>
                      <td data-label="Tickets"><span>{x.tickets}<small>For {showTime(x.at)}</small></span></td>
                      <td data-label="Total" className={admin.num}>{x.total ? formatInr(x.total) : "Free"}</td>
                      <td data-label="Status"><Status of={x.status} /></td>
                      <td><button type="button" className={tix.link} aria-label={`Details of ${x.name}, ${x.code}`} onClick={() => setOpen(x)}>Details</button></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              {pager}
              {open && <GuestDetails x={open} event={event.title} onClose={() => setOpen(null)} />}
            </>
          )}
        </>
      )}
    </>
  );
}
