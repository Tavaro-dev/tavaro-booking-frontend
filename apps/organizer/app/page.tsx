import Link from "next/link";
import styles from "@tavaro/ui/admin.module.css";
import { EventsList } from "@/components/EventsList";
import { requireStaff } from "@/lib/session";
import { TeamSettings } from "@/components/TeamSettings";
import { draftEvents, siteEvents } from "@/lib/site-events";
import { teamSettings } from "@/lib/team";
import { indiaNow } from "@/lib/tickets";

export default async function EventsPage() {
  await requireStaff();
  const [events, drafts, settings] = await Promise.all([siteEvents(), draftEvents(), teamSettings()]);
  return (
    <>
      <div className={styles.head}>
        <h1 className="display-3">Events</h1>
        <Link href="/events/build?template=blank" className="btn solid sm">Create event</Link>
      </div>
      <TeamSettings value={settings}><EventsList now={indiaNow()} events={[...events, ...drafts]} /></TeamSettings>
    </>
  );
}
