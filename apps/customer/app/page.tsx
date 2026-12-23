import Link from "next/link";
import { connection } from "next/server";
import { getEvents } from "@tavaro/core/events";
import type { EventInfo } from "@tavaro/core/rules";
import { EventPhoto } from "@/components/EventPhoto";
import { Notice, Page } from "@/components/Layout";
import { formatDate, formatInr } from "@tavaro/ui/format";
import { SITE_URL } from "@/lib/site";
import styles from "@/features/ticket-booking/ticket-booking.module.css";

/** Hidden tickets may be all there is, so there may be no price to show. */
function label({ ticketTypes, settings }: EventInfo) {
  const verb = settings.button === "Reserve a spot" ? "Reserve" : "Book";
  if (!ticketTypes.length) return verb;
  const low = Math.min(...ticketTypes.map((t) => t.price));
  return `${verb} · ${low ? `from ${formatInr(low)}` : ticketTypes.some((t) => t.price > 0) ? "free or paid" : "free"}`;
}

export default async function EventsPage() {
  await connection();
  const events = await getEvents();
  if (!events.length) {
    return (
      <Page>
        <Notice title="Nothing on sale just now." actions={<a href={`${SITE_URL}/experiences`} className="btn solid">See Experiences</a>}>
          New experiences are announced on our Experiences page first.
        </Notice>
      </Page>
    );
  }
  return (
    <Page>
      <p className="eyebrow">Tavaro Experiences</p>
      <h1 className="display-2 step-title">Book your tickets</h1>
      <div className={styles["event-grid"]}>
        {events.map((event) => (
          <article key={event.id}>
            <EventPhoto src={event.imageSrc} alt={event.imageAlt} />
            <p className="order-summary-muted">
              {formatDate(event.slots[0].startsAt)} · {event.venue}
            </p>
            <h2 className="display-3 tw:mt-[10px]">{event.title}</h2>
            <p className="order-summary-muted tw:mt-[10px]">{event.description}</p>
            <Link href={`/events/${event.id}`} className="btn solid sm tw:mt-[20px]">
              {event.slots.some((s) => s.left > 0) ? label(event) : "Sold out"}
            </Link>
          </article>
        ))}
      </div>
    </Page>
  );
}
