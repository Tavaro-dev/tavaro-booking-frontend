import { listEvents } from "@tavaro/core/organizer";
import { EventBuilder } from "@/components/EventBuilder";
import { TEMPLATES } from "@/lib/templates";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Build your event | Tavaro Organizer" };

export default async function BuildPage(props: PageProps<"/events/build">) {
  const me = await requireStaff();
  const { template } = await props.searchParams;
  const t = typeof template === "string" && template in TEMPLATES ? template : undefined;
  const statuses = Object.fromEntries((await listEvents()).map((e) => [e.id, e.status]));
  return <EventBuilder key={t ?? "draft"} template={t} statuses={statuses} admin={me.role === "admin"} />;
}
