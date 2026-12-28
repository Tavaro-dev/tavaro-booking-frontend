import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getEventAdmin, listEvents } from "@tavaro/core/organizer";
import { EventBuilder } from "@/components/EventBuilder";
import ui from "@/components/ui.module.css";
import { oneShape } from "@/lib/connect";
import { TEMPLATES } from "@/lib/templates";
import { TeamSettings } from "@/components/TeamSettings";
import { teamSettings } from "@/lib/team";
import { requireStaff } from "@/lib/session";
import { indiaNow } from "@/lib/tickets";

export const metadata = { title: "Build your event | Tavaro Organizer" };

export default async function BuildPage(props: PageProps<"/events/build">) {
  await requireStaff();
  const { template, event: id, draft } = await props.searchParams;
  const t = typeof template === "string" && template in TEMPLATES ? template : undefined;
  const event = typeof id === "string" ? await getEventAdmin(id) : undefined;
  if (typeof id === "string" && !event) notFound();
  if (event?.status === "cancelled") redirect(`/events/${event.id}`);
  if (event && !oneShape(event, indiaNow())) {
    return (
      <section className={ui.blank}>
        <h1 className="display-3">{event.title}</h1>
        <p>Its dates have different start times or places. The event builder uses the same ones for every date, so change this event on its own page.</p>
        <Link href={`/events/${event.id}?tab=details`} className="btn solid sm">Open event details</Link>
      </section>
    );
  }
  const [events, settings] = await Promise.all([listEvents(), teamSettings()]);
  const statuses = Object.fromEntries(events.map((e) => [e.id, e.status]));
  return <TeamSettings value={settings}><EventBuilder event={event} draft={typeof draft === "string" ? draft : undefined} template={t} statuses={statuses} /></TeamSettings>;
}
