import Link from "next/link";
import type { EventAdmin } from "@tavaro/core/organizer";
import { dateParts, siteMenu } from "@/lib/events";
import { indiaAt, indiaNow, showTime } from "@/lib/tickets";
import { Status } from "./bits";
import b from "./builder.module.css";
import site from "./site.module.css";

/** The dates of an event in the booking system as India time, and the first one still to come. */
export function datesOf(event: EventAdmin) {
  const now = indiaNow();
  const all = event.slots.map((s) => indiaAt(s.startsAt.getTime()));
  return { now, all, next: all.find((x) => x > now) ?? "" };
}

/** The menu for one event in the booking system, beside whichever of its pages is open. */
export function EventFrame({ event, at, children }: { event: EventAdmin; at: string; children: React.ReactNode }) {
  const { all, next } = datesOf(event);
  const more = all.filter((x) => x > next).length;
  return (
    <div className={`${b.wrap} ${site.page}`}>
      <aside className={`${b.rail} ${site.rail} no-print`}>
        <Link href="/" className={b.back}>← All events</Link>
        <div className={b.summary}>
          <h2>{event.title}</h2>
          <p>{next ? <>{showTime(next)}{more > 0 && <><br />and {more} more {more === 1 ? "date" : "dates"}</>}</> : all.length ? `Last held in ${dateParts(all.at(-1)!).month}` : "No dates yet"}</p>
          <p><Status of={event.status} /></p>
        </div>
        <nav aria-label="Event pages"><ul>
          {[["Overview", `/events/${event.id}`] as const, ...siteMenu(event.id, event.status)].map(([label, href]) => <li key={label}><Link href={href} className={b.item} aria-current={label === at ? "page" : undefined}>{label}</Link></li>)}
        </ul></nav>
      </aside>
      <div className={b.main}>{children}</div>
    </div>
  );
}
