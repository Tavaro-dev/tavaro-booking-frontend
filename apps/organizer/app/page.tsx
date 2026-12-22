import Link from "next/link";
import styles from "@tavaro/ui/admin.module.css";
import { EventsList } from "@/components/EventsList";
import { requireStaff } from "@/lib/session";
import { siteEvents } from "@/lib/site-events";
import { indiaNow } from "@/lib/tickets";

export default async function EventsPage() {
  await requireStaff();
  const events = await siteEvents();
  return (
    <>
      <div className={styles.head}>
        <h1 className="display-3">Events</h1>
        <Link href="/events/build?template=blank" className="btn solid sm">Create event</Link>
      </div>
      <EventsList now={indiaNow()} events={events} />
    </>
  );
}
