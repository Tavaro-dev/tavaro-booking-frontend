import type { Metadata } from "next";
import { cache } from "react";
import { getEvents } from "@tavaro/core/events";
import { paymentProvider } from "@tavaro/core/payments";
import { Notice, Page } from "@/components/Layout";
import { TicketBooking } from "@/features/ticket-booking/TicketBooking";
import { CONTACT, SITE_URL } from "@/lib/site";

const getEvent = cache(async (id: string) => (await getEvents(id)).at(0));

export async function generateMetadata(props: PageProps<"/events/[id]">): Promise<Metadata> {
  const event = await getEvent((await props.params).id);
  return event ? { title: `Book Tickets — ${event.title} | Tavaro`, description: event.description } : {};
}

export default async function BookPage(props: PageProps<"/events/[id]">) {
  const event = await getEvent((await props.params).id);
  const back = <a href={`${SITE_URL}/experiences`} className="btn solid">Back to Experiences</a>;
  if (!event) {
    return (
      <Page>
        <Notice title="This event isn't on sale." actions={back}>
          It may have finished, or tickets may not be open yet.
        </Notice>
      </Page>
    );
  }
  if (paymentProvider() === "off") {
    return (
      <Page>
        <Notice title="Online booking is coming soon." actions={back}>
          To book {event.title}, reach us on {CONTACT.phone} or {CONTACT.email}.
        </Notice>
      </Page>
    );
  }
  return (
    <Page>
      <a href={`${SITE_URL}/experiences/${event.id}`} className="text-link tw:mb-[40px] tw:inline-flex">
        ← Back to {event.title}
      </a>
      <TicketBooking event={event} />
    </Page>
  );
}
