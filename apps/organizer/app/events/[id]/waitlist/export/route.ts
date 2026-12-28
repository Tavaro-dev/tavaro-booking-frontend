import { getEventAdmin, listWaiting, type Waiting } from "@tavaro/core/organizer";
import { formatWhen } from "@tavaro/ui/format";
import { csvFile, fileName } from "@/lib/csv";
import { requireStaff } from "@/lib/session";

const STATE: Record<Waiting["state"], string> = { waiting: "Waiting", offered: "Offered a place", booked: "Booked", missed: "Offer ran out" };

/** Everyone on an event's waitlist, in the order they joined. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if ((await requireStaff()).blocked?.includes("export")) return new Response("An admin switched off downloads for you.", { status: 403 });
  const event = await getEventAdmin((await params).id);
  if (!event) return new Response("Not found", { status: 404 });
  const list = await listWaiting(event.id);
  return csvFile(fileName(event.title, "waitlist").replace(/\.csv$/, ""), [
    ["Name", "Email", "Phone", "Ticket", "How many", "For", "Joined", "Status"],
    ...list.map((x) => [x.name, x.email, x.phone, x.ticket, x.count, formatWhen(x.startsAt), formatWhen(x.joinedAt), STATE[x.state]]),
  ]);
}
