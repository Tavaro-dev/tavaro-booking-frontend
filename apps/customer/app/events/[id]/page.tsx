import type { Metadata } from "next";
import { cache } from "react";
import { getEvents } from "@tavaro/core/events";
import { paymentProvider } from "@tavaro/core/payments";
import { Notice, Page } from "@/components/Layout";
import { TicketBooking } from "@/features/ticket-booking/TicketBooking";
import { indiaNow } from "@tavaro/core/offer";
import { PasswordGate } from "@/features/ticket-booking/PasswordGate";
import { hasPass } from "@/lib/pass";
import { CONTACT, SITE_URL } from "@/lib/site";

const getEvent = cache(async (id: string) => (await getEvents(id)).at(0));

export async function generateMetadata(props: PageProps<"/events/[id]">): Promise<Metadata> {
  const event = await getEvent((await props.params).id);
  if (event && !(await hasPass(event.id, event.pass))) return { title: "Private event | Tavaro", robots: { index: false, follow: false } };
  return event ? { ...(event.settings.access !== "public" && { robots: { index: false, follow: false } }), title: `Book Tickets — ${event.title} | Tavaro`, description: event.description } : {};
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
  if (!(await hasPass(event.id, event.pass))) return <Page><PasswordGate id={event.id} /></Page>;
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
      <a href={event.settings.access === "public" ? `${SITE_URL}/experiences/${event.id}` : `${SITE_URL}/experiences`} className="text-link tw:mb-[40px] tw:inline-flex">
        ← Back to {event.settings.access === "public" ? event.title : "Experiences"}
      </a>
      {/* The pass must never reach the browser from here. */}
      <TicketBooking event={Object.assign({ ...event }, { pass: "" })} now={indiaNow()} />
    </Page>
  );
}
