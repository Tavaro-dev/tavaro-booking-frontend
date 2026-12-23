"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadDraft } from "@/lib/draft";
import * as G from "@/lib/guests";
import * as H from "@/lib/home";
import { allPlaces } from "@/lib/dates";
import * as T from "@/lib/tickets";
import admin from "@tavaro/ui/admin.module.css";
import styles from "./home.module.css";

const part = (at: string, o: Intl.DateTimeFormatOptions) => new Date(`${at}:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", ...o });

/** The soonest event as a ticket: one on sale in the booking system, or an older one published only in this browser. */
export function NextEvent({ booked, now: loaded }: { booked: H.Upcoming | null; now: string }) {
  const [e, setE] = useState(booked);
  const [now, setNow] = useState(loaded);
  useEffect(() => {
    const at = T.indiaNow();
    const d = loadDraft();
    const mine = d && !d.pub.site && H.fromDraft(d, at, G.totals(d, at).people, allPlaces(d));
    setNow(at); // eslint-disable-line react-hooks/set-state-in-effect -- the browser's saved event is only known after hydration
    if (mine && (!booked || mine.start < booked.start)) setE(mine);
  }, [booked]);
  if (!e) {
    return (
      <section className={styles.none}>
        <h2>No event on sale yet</h2>
        <p>Publish an event and it shows here, with the days to go and how many people have booked.</p>
      </section>
    );
  }
  const [figure, words] = H.toGo(e.start, now);
  const coming = H.timeline(e, now).filter((m) => H.daysTo(m.at, now) >= 0).slice(0, 4);
  return (
    <section aria-labelledby="next-title">
      <div className={styles.ticket}>
        {e.cover && <div className={styles.photo} style={{ backgroundImage: `url(${e.cover})` }} />}
        <div className={styles.body}>
          <div>
            <h2 id="next-title">{e.title}</h2>
            <p>{e.liveAt > now ? `Goes live ${T.showTime(e.liveAt)}` : `${part(e.start, { weekday: "long" })}, ${T.showTime(e.start)}`}</p>
          </div>
          <div className={styles.seats}>
            <p><strong>{e.sold.toLocaleString("en-IN")}</strong> of {e.capacity.toLocaleString("en-IN")} places booked{e.sample && <span className={admin.sample}>Sample data</span>}</p>
            <span aria-hidden="true"><i style={{ width: `${e.capacity ? Math.min(100, (e.sold / e.capacity) * 100) : 0}%` }} /></span>
          </div>
        </div>
        <div className={styles.stub}>
          <p><strong>{figure}</strong>{words}</p>
          <Link href={e.href} className="btn outline ghost sm" aria-label={`Open ${e.title}`}>Open event</Link>
        </div>
      </div>

      <ol className={styles.line} aria-label="What happens next">
        {coming.map((m) => {
          const today = H.daysTo(m.at, now) === 0;
          return (
            <li key={m.title} data-big={m.big ? "" : undefined} aria-current={today ? "date" : undefined}>
              <time dateTime={m.at.slice(0, 10)}>{today ? "Today" : part(m.at, { weekday: "short", day: "numeric", month: "short" })}</time>
              <h3>{m.title}</h3>
              <p>{m.text}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
