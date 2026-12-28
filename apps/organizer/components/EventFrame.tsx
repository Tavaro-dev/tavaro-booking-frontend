import Link from "next/link";
import type { EventAdmin } from "@tavaro/core/organizer";
import { dateParts, siteMenu } from "@/lib/events";
import { indiaAt, indiaNow, showTime } from "@/lib/tickets";
import { Status } from "./bits";
import ui from "./ui.module.css";
import site from "./site.module.css";

/** The dates of an event in the booking system as India time, and the first one still to come. */
export function datesOf(event: EventAdmin) {
  const now = indiaNow();
  const all = event.slots.map((s) => indiaAt(s.startsAt.getTime()));
  return { now, all, next: all.find((x) => x > now) ?? "" };
}

/** The menu for one event in the booking system, above whichever of its pages is open. */
export function EventFrame({ event, at, children }: { event: EventAdmin; at: string; children: React.ReactNode }) {
  const { all, next } = datesOf(event);
  const more = all.filter((x) => x > next).length;
  return (
    <div className={`${site.page} ${site.wrap}`}>
      <header className={`${site.top} no-print`}>
        <Link href="/" className={ui.back}>← All events</Link>
        <div className={site.title}>
          <h2>{event.title}</h2>
          <Status of={event.status === "published" && event.goesLiveAt && event.goesLiveAt > new Date() ? "scheduled" : event.status} />
          <p>{next ? `${showTime(next)}${more > 0 ? ` and ${more} more ${more === 1 ? "date" : "dates"}` : ""}` : all.length ? `Last held in ${dateParts(all.at(-1)!).month}` : "No dates yet"}</p>
        </div>
        <nav aria-label="Event pages"><ul>
          {[["Overview", `/events/${event.id}`] as const, ...siteMenu(event)].map(([label, href]) => <li key={label}><Link href={href} aria-current={label === at ? "page" : undefined}>{label}</Link></li>)}
        </ul></nav>
      </header>
      <div className={ui.main}>{children}</div>
    </div>
  );
}
