"use client";

import Link from "next/link";
import * as C from "@/lib/customers";
import type { Customer } from "@/lib/dummy";
import { dateParts } from "@/lib/events";
import { holds, STATUS } from "@/lib/guests";
import { rupees, showTime } from "@/lib/tickets";
import { CustomerNotes } from "./CustomerNotes";
import { money, what } from "./GuestPages";
import { Paged } from "./Pages";
import { useKept } from "./useKept";
import { Months, Year } from "./Year";
import pass from "./account.module.css";
import b from "./builder.module.css";
import styles from "./customers.module.css";
import ev from "./event.module.css";

export function CustomerPage({ c }: { c: Customer }) {
  const [kept] = useKept();
  const p = kept && C.guestBook(kept.d, kept.past, kept.now).find((x) => x.c.id === c.id)!;
  return (
    <div className={styles.one}>
      <Link href="/customers" className={b.back}>← All customers</Link>
      <section className={`${pass.pass} ${styles.pass}`}>
        <div className={pass.holder}>
          <div><h1>{c.name}</h1><p>{c.city}{c.tags.includes("VIP") && <span className={styles.vip}>VIP</span>}</p></div>
          <div className={styles.reach}><a href={`mailto:${c.email}`}>{c.email}</a><a href={`tel:${c.phone.replaceAll(" ", "")}`}>{c.phone}</a></div>
        </div>
        <div className={pass.stub}>
          <h2>{p ? rupees(p.spent) : " "}</h2>
          {p && <ul>
            <li>{p.count ? `spent on ${p.count} ${p.count === 1 ? "booking" : "bookings"}` : "No bookings that went ahead"}</li>
            {p.usual > 0 && <li>{p.usual === 1 ? "Usually books for one" : `Usually books for ${p.usual}`}</li>}
            {p.last && <li>Last booked {C.ago(p.last, kept.now).toLowerCase()}</li>}
            <li>Customer since {dateParts(`${c.joined}T00:00`).month}</li>
          </ul>}
        </div>
      </section>

      {p && (
        <>
          <section className={styles.past}>
            <header><h2>The past year</h2><p>Each dot is a booking. A bigger dot means more people.</p></header>
            <Months now={kept.now} />
            <Year list={p.list} now={kept.now} />
          </section>
          <div className={ev.pair}>
            <section>
              <header><h2>Bookings</h2></header>
              <Paged>{p.list.map((e) => (
                <li key={e.code} className={styles.row} data-off={holds(e) ? undefined : ""}>
                  <div><strong><Link href={`/bookings?open=${e.code}`}>{e.event}</Link></strong><p>{what(e)}</p><p>{showTime(e.at)}</p></div>
                  <div><strong>{money(e)}</strong><p>{e.status === "paid" ? e.pay : STATUS[e.status]}</p></div>
                </li>
              ))}</Paged>
            </section>
            <section className={styles.notes}>
              <header><h2>Notes</h2></header>
              <p>For now these are kept in this browser only.</p>
              <CustomerNotes id={c.id} initial={c.notes} />
            </section>
          </div>
        </>
      )}
    </div>
  );
}
