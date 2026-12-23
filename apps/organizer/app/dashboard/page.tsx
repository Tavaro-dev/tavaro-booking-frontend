import Link from "next/link";
import { listEvents } from "@tavaro/core/organizer";
import { formatInr } from "@tavaro/ui/format";
import { Checklist } from "@/components/Checklist";
import styles from "@/components/home.module.css";
import { NextEvent } from "@/components/NextEvent";
import { type Upcoming } from "@/lib/home";
import { indiaAt, indiaNow } from "@/lib/tickets";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Dashboard | Tavaro Organizer" };

const TEMPLATES = [["concert", "Concert"], ["workshop", "Workshop"], ["party", "Party"]] as const;

export default async function Dashboard() {
  const staff = await requireStaff();
  const events = await listEvents();
  const now = indiaNow();
  const sum = (of: (e: (typeof events)[number]) => number) => events.reduce((n, e) => n + of(e), 0);
  const next = events.find((e) => e.status === "published" && e.nextDate);
  const booked: Upcoming | null = next?.nextDate ? { title: next.title, start: indiaAt(next.nextDate.getTime()), end: "", liveAt: "", onSale: "", refundBy: "", sold: next.sold, capacity: next.capacity, cover: "", href: `/events/${next.id}`, sample: false } : null;
  const numbers = [
    ["People booked", sum((e) => e.sold), "/bookings"],
    ["Revenue", formatInr(sum((e) => e.revenue)), "/finance"],
    ["Events on sale", events.filter((e) => e.status === "published").length, "/"],
    ["Refunds due", sum((e) => e.refundsDue), "/bookings"],
  ] as const;
  return (
    <div className={styles.home}>
      <div className={styles.hello}>
        <h1 className="display-3">Hello, {staff.name.split(" ")[0]}</h1>
        <Link href="/events/build?template=blank" className="btn solid sm">Create event</Link>
      </div>

      <NextEvent booked={booked} now={now} />

      <ul className={styles.numbers} aria-label="All your events">
        {numbers.map(([label, value, href]) => <li key={label}><Link href={href}>{label}<strong>{value}</strong></Link></li>)}
      </ul>

      <div className={styles.columns}>
        <div>
          <section className={styles.card}>
            <h2>Tickets sold</h2>
            <p className={styles.note}>No ticket sales yet. They show up here after guests book.</p>
          </section>

          <section className={styles.card}>
            <h2>Recent activity</h2>
            <p className={styles.note}>Nothing has happened yet.</p>
          </section>
        </div>

        <div>
          <Checklist admin={staff.role === "admin"} onSale={events.some((e) => e.status === "published")} />

          <section className={styles.card}>
            <h2>Start from a template</h2>
            <p className={styles.note}>We fill in a first draft that you can change.</p>
            <ul className={styles.templates}>
              {TEMPLATES.map(([k, label]) => <li key={k}><Link href={`/events/build?template=${k}`}>{label}</Link></li>)}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
