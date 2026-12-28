"use client";

import Link from "next/link";
import { useState } from "react";
import type { Question } from "@tavaro/core/offer";
import { answersOf } from "@/lib/answers";
import type { Guest } from "@/lib/events";
import { GuestDetails } from "./GuestDetails";
import { Paged } from "./Pages";
import { useCan } from "./Me";
import ui from "./ui.module.css";
import styles from "./options.module.css";

/** What guests answered, one question at a time. Pressing a name opens that guest. */
export function EventAnswers({ id, title, open, questions, list }: { id: string; title: string; /** Not cancelled, so questions can still change. */ open: boolean; questions: Question[]; list: Guest[] }) {
  const [guest, setGuest] = useState<Guest | null>(null);
  const mayDownload = useCan("export");
  const parts = answersOf(questions, list);
  return (
    <>
      <div className={ui.topbar}>
        <h1 className="display-3">Answers</h1>
        <div>
          {open && parts.length > 0 && <Link className={ui.link} href={`/events/${id}?tab=form`}>Edit questions</Link>}
          {mayDownload && list.some((x) => x.answers.length) && <a href={`/bookings/export?event=${encodeURIComponent(id)}`} className="btn outline sm">Download</a>}
        </div>
      </div>
      {!parts.length && (
        <section className={ui.blank}><h2>No questions yet</h2><p>Ask guests something when they book, and their answers show up here.</p>
          {open && <Link href={`/events/${id}?tab=form`} className="btn solid sm">Add a question</Link>}</section>
      )}
      <div className={styles.answers}>{parts.map((x) => (
        <section key={x.id} className={ui.card} data-rows="">
          <h2>{x.text}</h2>
          <p className={`${ui.note} ${ui.hint}`}>{x.answered}{x.of !== null && ` of ${x.of}`} {(x.of ?? x.answered) === 1 ? "booking" : "bookings"} answered{x.gone && ". No longer asked"}</p>
          {x.counts && <ul>{x.counts.map(([name, n]) => <li key={name}><span>{name}</span><b>{n}</b><i style={{ width: `${x.list.length ? (n / x.list.length) * 100 : 0}%` }} /></li>)}</ul>}
          {x.list.length > 0 && (
            <details open={!x.counts}>
              <summary>See who answered</summary>
              <Paged className={styles.each}>{x.list.map((a) => (
                <li key={`${a.booking.id} ${a.n}`}>
                  <div><button type="button" className={ui.link} onClick={() => setGuest(a.booking)}>{a.booking.name}</button>{x.list.some((o) => o.booking === a.booking && o.n > 0) && <small>Ticket {a.n + 1}</small>}</div>
                  <p>{a.value}</p>
                </li>
              ))}</Paged>
            </details>
          )}
        </section>
      ))}</div>
      {guest && <GuestDetails x={guest} event={title} onClose={() => setGuest(null)} />}
    </>
  );
}
