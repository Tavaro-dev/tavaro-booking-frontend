"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionForm } from "@tavaro/ui/ActionForm";
import type { About } from "@tavaro/core/organizer";
import { formatInr } from "@tavaro/ui/format";
import { eraseCustomerAction, saveCustomerNoteAction, saveLabelsAction, stopNewsAction } from "@/app/actions";
import * as C from "@/lib/customers";
import { dateParts, ticketsText } from "@/lib/events";
import { showTime } from "@/lib/tickets";
import { GuestDetails } from "./GuestDetails";
import { useAdmin } from "./Me";
import { Paged } from "./Pages";
import { Status } from "./bits";
import { Said } from "./screen";
import { Months, Year } from "./Year";
import ui from "./ui.module.css";
import pass from "@tavaro/ui/account.module.css";
import styles from "./customers.module.css";

/** Always there to choose, next to the labels the team made. */
const IDEAS = ["VIP", "Corporate", "Press"];
const times = (n: number) => `${n} ${n === 1 ? "booking" : "bookings"}`;

export function CustomerPage({ p, note, about, now }: { p: C.Person; note: string; about: About & { known: string[] }; now: string }) {
  const [open, setOpen] = useState<C.Visit | null>(null);
  const [said, setSaid] = useState("");
  const admin = useAdmin();
  const offers = [...new Set(p.list.flatMap((x) => (x.status === "paid" ? x.offers.map((o) => o.name) : [])))];
  const labels = [...new Set([...about.labels, ...about.known, ...IDEAS])];
  return (
    <div className={styles.one}>
      <Link href="/customers" className={ui.back}>← All customers</Link>
      <Said text={said} />
      <section className={`${pass.pass} ${styles.pass}`}>
        <div className={pass.holder}>
          <div><h1>{p.name}</h1><p>{p.city}</p>{about.labels.length > 0 && <p className={styles.labels}>{about.labels.map((x) => <span key={x} className={styles.vip}>{x}</span>)}</p>}</div>
          <div className={styles.reach}>{p.email && <a href={`mailto:${p.email}`}>{p.email}</a>}{p.phone && <a href={`tel:${p.phone.replaceAll(" ", "")}`}>{p.phone}</a>}</div>
        </div>
        <div className={pass.stub}>
          <h2>{formatInr(p.spent)}</h2>
          <ul>
            <li>{p.count ? `spent on ${p.count} ${p.count === 1 ? "booking" : "bookings"}` : "No bookings that went ahead"}</li>
            {p.count > 1 && <li>{p.usual === 1 ? "Usually books for one" : `Usually books for ${p.usual}`}</li>}
            {p.last && <li>Last booked {C.ago(p.last, now).toLowerCase()}</li>}
            <li>Customer since {dateParts(p.joined).month}</li>
            {about.came + about.missed > 0 && <li>{about.missed ? `Came for ${about.came} of ${times(about.came + about.missed)}` : `Came every time, ${times(about.came)}`}</li>}
            {about.deals > 0 && <li>Used an offer on {times(about.deals)}{offers.length > 0 && `: ${offers.join(", ")}`}</li>}
          </ul>
        </div>
      </section>

      <section className={styles.past}>
        <header><h2>The past year</h2><p>Each dot is a booking. A bigger dot means more people.</p></header>
        <Months now={now} />
        <Year list={p.list} now={now} />
      </section>
      <div className={ui.halves}>
        <section>
          <header><h2>Bookings</h2></header>
          <Paged>{p.list.map((x) => (
            <li key={x.id} className={styles.row} data-off={x.status === "paid" ? undefined : ""}>
              <div><strong><button type="button" className={ui.link} onClick={() => setOpen(x)}>{x.event}</button></strong><p>{ticketsText(x.tickets)}</p><p>For {showTime(x.at)}</p></div>
              <div><strong>{x.total ? formatInr(x.total) : "Free"}</strong><p><Status of={x.refunding ? "refunding" : x.status} /></p></div>
            </li>
          ))}</Paged>
        </section>
        <section className={styles.notes}>
          <header><h2>Labels</h2></header>
          <p>Group customers your own way, then filter by a label. Only your team can see them.</p>
          <ActionForm action={saveLabelsAction} id={p.id} submit="Save labels" small>
            <div key={about.labels.join()} className={styles.pick}>{labels.map((x) => <label key={x}><input type="checkbox" name="label" value={x} defaultChecked={about.labels.includes(x)} />{x}</label>)}</div>
            <input key={`new ${about.labels.join()}`} name="new" aria-label="New label" placeholder="Add a new label" maxLength={100} autoComplete="off" />
          </ActionForm>
          <header><h2>News and offers</h2></header>
          <p>{about.news === null ? "They haven't been asked yet. Only write to them about their bookings." : about.news ? "They agreed to get news and offers from you." : "They don't want news and offers. Only write to them about their bookings."}</p>
          {about.news && <ActionForm action={stopNewsAction} id={p.id} submit="They asked to stop" plain confirm={`Stop news and offers for ${p.name}?\nOnly they can turn it on again, by ticking the box when they next book.`} yes="Stop" />}
          <header><h2>Notes</h2></header>
          <p>Only your team can see these.</p>
          <ActionForm action={saveCustomerNoteAction} id={p.id} submit="Save note" small>
            <textarea name="note" aria-label="Notes" defaultValue={note} maxLength={2000} placeholder="Add a note about this customer" />
          </ActionForm>
          {admin && <div className={styles.erase}>
            <h3>Remove their details</h3>
            <p>For a guest who asks you to. Their name, contact details and answers go for good. What was sold stays in your accounts.</p>
            <ActionForm action={eraseCustomerAction} id={p.id} submit="Remove details" plain danger confirm={`Remove everything about ${p.name}?\nTheir name, email, phone, address, answers and notes are deleted from every booking. The amounts stay. This can't be undone.`} />
          </div>}
        </section>
      </div>
      {open && <GuestDetails x={open} event={open.event} person={false} onDone={(text) => { setOpen(null); setSaid(text); }} onClose={() => setOpen(null)} />}
    </div>
  );
}
