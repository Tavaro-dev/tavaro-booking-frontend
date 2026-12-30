"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { Question } from "@tavaro/core/offer";
import { answersOf } from "@/lib/answers";
import type { Guest } from "@/lib/events";
import { GuestDetails } from "./GuestDetails";
import { Paged } from "./Pages";
import b from "./builder.module.css";
import styles from "./answers.module.css";
import tix from "./tickets.module.css";

type Who = { booking: Guest; n: number };

/** What guests answered, one question at a time. Opening an answer shows who gave it, and pressing a name opens that guest. */
export function EventAnswers({ id, title, open, questions, list }: { id: string; title: string; /** Not cancelled, so questions can still change. */ open: boolean; questions: Question[]; list: Guest[] }) {
  const [guest, setGuest] = useState<Guest | null>(null);
  const parts = answersOf(questions, list);
  return (
    <>
      <div className={b.topbar}>
        <h1 className="display-3">Answers</h1>
        <div>
          {open && parts.length > 0 && <Link className={tix.link} href={`/events/${id}?tab=form`}>Edit questions</Link>}
          {list.some((x) => x.answers.length) && <a href={`/events/${id}/bookings/export`} className="btn outline sm">Download</a>}
        </div>
      </div>
      {!parts.length && (
        <section className={tix.blank}><h2>No questions yet</h2><p>Ask guests something when they book, and their answers show up here.</p>
          {open && <Link href={`/events/${id}?tab=form`} className="btn solid sm">Add a question</Link>}</section>
      )}
      {parts.some((x) => x.groups && x.list.length) && <p className={styles.intro}>Open an answer to see who gave it. {list.some((x) => x.answers.some((a) => a.n > 0)) ? "The numbers count tickets." : "The numbers count bookings, not people."}</p>}
      <div className={styles.answers}>{parts.map((x) => {
        const name = ({ booking, n }: Who) => (
          <button type="button" className={styles.name} onClick={() => setGuest(booking)}>
            <span>{booking.name}</span>{x.list.some((o) => o.booking === booking && o.n > 0) && <small>Ticket {n + 1}</small>}
          </button>
        );
        return (
          <section key={x.id} className={b.card} data-rows="">
            <h2 className={styles.ask}>{x.text}</h2>
            <p className={`${b.note} ${b.hint}`}>{x.answered}{x.of !== null && ` of ${x.of}`} {(x.of ?? x.answered) === 1 ? "booking" : "bookings"} answered{x.gone && ". No longer asked"}</p>
            {x.groups
              ? <ul className={styles.tally}>{x.groups.map(([choice, who]) => <Choice key={choice} label={choice} who={who} of={x.list.length} name={name} />)}</ul>
              : x.list.length > 0 && <Paged className={styles.said}>{x.list.map((a) => <li key={`${a.booking.id} ${a.n}`}><p>{a.value}</p>{name(a)}</li>)}</Paged>}
            {x.quiet.length > 0 && <ul className={styles.quiet}><Choice label={x.quiet.length === 1 ? "Booking with no answer yet" : "Bookings with no answer yet"} who={x.quiet.map((booking) => ({ booking, n: 0 }))} name={name} /></ul>}
          </section>
        );
      })}</div>
      {guest && <GuestDetails x={guest} event={title} onClose={() => setGuest(null)} />}
    </>
  );
}

/** One answer, how many gave it, and who. `of` is every answer given, for the bar. */
function Choice({ label, who, of, name }: { label: string; who: Who[]; of?: number; name: (x: Who) => ReactNode }) {
  const row = <><b>{who.length}</b><span>{label}{of !== undefined && <i aria-hidden="true"><i style={{ width: `${of ? (who.length / of) * 100 : 0}%` }} /></i>}</span></>;
  if (!who.length) return <li className={styles.none}><div className={styles.row}>{row}</div></li>;
  return (
    <li><details>
      <summary className={styles.row}>{row}</summary>
      <ul className={styles.names}>{who.map((x) => <li key={`${x.booking.id} ${x.n}`}>{name(x)}</li>)}</ul>
    </details></li>
  );
}
