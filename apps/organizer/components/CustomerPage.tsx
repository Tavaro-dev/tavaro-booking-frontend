"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionForm } from "@tavaro/ui/ActionForm";
import { formatInr } from "@tavaro/ui/format";
import { saveCustomerNoteAction } from "@/app/actions";
import * as C from "@/lib/customers";
import { dateParts, ticketsText } from "@/lib/events";
import { showTime } from "@/lib/tickets";
import { GuestDetails } from "./GuestDetails";
import { Paged } from "./Pages";
import { Status } from "./bits";
import { Months, Year } from "./Year";
import pass from "@tavaro/ui/account.module.css";
import b from "./builder.module.css";
import styles from "./customers.module.css";
import ev from "./event.module.css";
import tix from "./tickets.module.css";

export function CustomerPage({ p, note, now }: { p: C.Person; note: string; now: string }) {
  const [open, setOpen] = useState<C.Visit | null>(null);
  return (
    <div className={styles.one}>
      <Link href="/customers" className={b.back}>← All customers</Link>
      <section className={`${pass.pass} ${styles.pass}`}>
        <div className={pass.holder}>
          <div><h1>{p.name}</h1><p>{p.city}</p></div>
          <div className={styles.reach}>{p.email && <a href={`mailto:${p.email}`}>{p.email}</a>}{p.phone && <a href={`tel:${p.phone.replaceAll(" ", "")}`}>{p.phone}</a>}</div>
        </div>
        <div className={pass.stub}>
          <h2>{formatInr(p.spent)}</h2>
          <ul>
            <li>{p.count ? `spent on ${p.count} ${p.count === 1 ? "booking" : "bookings"}` : "No bookings that went ahead"}</li>
            {p.count > 1 && <li>{p.usual === 1 ? "Usually books for one" : `Usually books for ${p.usual}`}</li>}
            {p.last && <li>Last booked {C.ago(p.last, now).toLowerCase()}</li>}
            <li>Customer since {dateParts(p.joined).month}</li>
          </ul>
        </div>
      </section>

      <section className={styles.past}>
        <header><h2>The past year</h2><p>Each dot is a booking. A bigger dot means more people.</p></header>
        <Months now={now} />
        <Year list={p.list} now={now} />
      </section>
      <div className={ev.pair}>
        <section>
          <header><h2>Bookings</h2></header>
          <Paged>{p.list.map((x) => (
            <li key={x.id} className={styles.row} data-off={x.status === "paid" ? undefined : ""}>
              <div><strong><button type="button" className={tix.link} onClick={() => setOpen(x)}>{x.event}</button></strong><p>{ticketsText(x.tickets)}</p><p>For {showTime(x.at)}</p></div>
              <div><strong>{x.total ? formatInr(x.total) : "Free"}</strong><p><Status of={x.status} /></p></div>
            </li>
          ))}</Paged>
        </section>
        <section className={styles.notes}>
          <header><h2>Notes</h2></header>
          <p>Only your team can see these.</p>
          <ActionForm action={saveCustomerNoteAction} id={p.id} submit="Save note" small>
            <textarea name="note" aria-label="Notes" defaultValue={note} maxLength={2000} placeholder="Add a note about this customer" />
          </ActionForm>
        </section>
      </div>
      {open && <GuestDetails x={open} event={open.event} onClose={() => setOpen(null)} />}
    </div>
  );
}
