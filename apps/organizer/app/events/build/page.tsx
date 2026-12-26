import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getEventAdmin, listEvents } from "@tavaro/core/organizer";
import { EventBuilder } from "@/components/EventBuilder";
import tix from "@/components/tickets.module.css";
import { oneShape } from "@/lib/connect";
import { TEMPLATES } from "@/lib/templates";
import { requireStaff } from "@/lib/session";
import { indiaNow } from "@/lib/tickets";

export const metadata = { title: "Build your event | Tavaro Organizer" };

export default async function BuildPage(props: PageProps<"/events/build">) {
  const me = await requireStaff();
  const { template, event: id } = await props.searchParams;
  const t = typeof template === "string" && template in TEMPLATES ? template : undefined;
  const event = typeof id === "string" ? await getEventAdmin(id) : undefined;
  if (typeof id === "string" && !event) notFound();
  if (event?.status === "cancelled") redirect(`/events/${event.id}`);
  if (event && !oneShape(event, indiaNow())) {
    return (
      <section className={tix.blank}>
        <h1 className="display-3">{event.title}</h1>
        <p>Its dates have different start times or places. The event builder uses the same ones for every date, so change this event on its own page.</p>
        <Link href={`/events/${event.id}?tab=details`} className="btn solid sm">Open event details</Link>
      </section>
    );
  }
  const statuses = Object.fromEntries((await listEvents()).map((e) => [e.id, e.status]));
  return <EventBuilder key={event?.id ?? t ?? "draft"} event={event} template={t} statuses={statuses} admin={me.role === "admin"} />;
}
