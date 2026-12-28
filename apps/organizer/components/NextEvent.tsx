import Link from "next/link";
import { dateParts } from "@/lib/events";
import { toGo } from "@/lib/home";
import { showTime } from "@/lib/tickets";
import styles from "./home.module.css";

export type Upcoming = { id: string; title: string; /** India time, `YYYY-MM-DDTHH:mm`. */ start: string; sold: number; capacity: number };

/** The soonest event on sale, as a ticket. */
export function NextEvent({ event: e, now }: { event?: Upcoming; now: string }) {
  if (!e) {
    return (
      <section className={`${styles.none} ${styles.next}`}>
        <h2>No event on sale yet</h2>
        <p>Publish an event and it shows here, with the days to go and how many people have booked.</p>
      </section>
    );
  }
  const [figure, words] = toGo(e.start, now);
  return (
    <section className={`${styles.ticket} ${styles.next}`} aria-labelledby="next-title">
      <div className={styles.body}>
        <div>
          <h2 id="next-title">{e.title}</h2>
          <p>{dateParts(e.start).weekday}, {showTime(e.start)}</p>
        </div>
        <div className={styles.seats}>
          <p><strong>{e.sold.toLocaleString("en-IN")}</strong> of {e.capacity.toLocaleString("en-IN")} places booked</p>
          <span aria-hidden="true"><i style={{ width: `${e.capacity ? Math.min(100, (e.sold / e.capacity) * 100) : 0}%` }} /></span>
        </div>
      </div>
      <div className={styles.stub}>
        <p><strong>{figure}</strong>{words}</p>
        <Link href={`/events/${e.id}`} className="btn outline ghost sm" aria-label={`Open ${e.title}`}>Open event</Link>
      </div>
    </section>
  );
}
