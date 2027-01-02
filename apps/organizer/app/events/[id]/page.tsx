import Link from "next/link";
import { notFound } from "next/navigation";
import { getEventAdmin, listBookings, type EventAdmin } from "@tavaro/core/organizer";
import { ActionForm, Field } from "@tavaro/ui/ActionForm";
import { formatInr } from "@tavaro/ui/format";
import { datesOf, EventFrame } from "@/components/EventFrame";
import { EventAnswers } from "@/components/EventAnswers";
import { EventForm } from "@/components/EventForm";
import { LiveOrderForm } from "@/components/LiveOrderForm";
import { LiveTickets } from "@/components/LiveTickets";
import { Paged } from "@/components/Pages";
import { Room } from "@/components/Room";
import { Part } from "@/components/TicketsStep";
import b from "@/components/builder.module.css";
import ev from "@/components/event.module.css";
import site from "@/components/site.module.css";
import tix from "@/components/tickets.module.css";
import { dateParts, guestsOf, ticketsText } from "@/lib/events";
import { toGo } from "@/lib/home";
import { requireStaff } from "@/lib/session";
import { hoursBefore, indiaAt, showTime } from "@/lib/tickets";
import * as act from "../../actions";

const n = (x: number) => x.toLocaleString("en-IN");
const PAGES = { answers: ["Answers", Answers], dates: ["Dates", Dates], tickets: ["Tickets", Tickets], form: ["Order form", LiveOrderForm], details: ["Event details", Details] } as const;

export default async function EventPage(props: PageProps<"/events/[id]">) {
  await requireStaff();
  const event = await getEventAdmin((await props.params).id);
  if (!event) notFound();
  const { tab } = await props.searchParams;
  const open = event.status !== "cancelled";
  const [name, Page] = (tab === "dates" || tab === "tickets" || (tab === "answers" && event.status !== "draft") || ((tab === "form" || tab === "details") && open)) ? PAGES[tab] : ["Overview", Overview] as const;
  return <EventFrame event={event} at={name}><Page event={event} open={open} /></EventFrame>;
}

type Props = { event: EventAdmin; /** Not cancelled, so it can still change. */ open: boolean };

/* ---------- Overview ---------- */

async function Overview({ event, open }: Props) {
  const { slots, ticketTypes, status, id } = event;
  const { now, all, next } = datesOf(event);
  const bookings = await listBookings(id);
  const sum = (of: (s: (typeof slots)[number]) => number) => slots.reduce((x, s) => x + of(s), 0);
  const week = hoursBefore(now, 7 * 24);
  const people = sum((s) => s.sold);
  const fresh = Math.min(people, bookings.filter((x) => x.status === "paid" && indiaAt(x.paidAt.getTime()) >= week).reduce((x, y) => x + y.people, 0));
  const fee = bookings.reduce((x, y) => x + (y.status === "paid" ? y.fee : 0), 0);
  const due = bookings.filter((x) => x.status === "refund_due");
  const heading = status === "cancelled" ? "This event is cancelled" : status === "draft" ? "Get it ready to sell" : next ? toGo(next, now).join(" ") : all.length ? "Every date is over" : "No dates yet";
  const todo = status === "draft" ? [!event.imageId && ["Add a photo", "details"], !next && ["Add a date still to come", "dates"], !ticketTypes.length && ["Add a ticket", "tickets"]].filter((x) => x !== false) : [];
  const page = `/events/${id}`;

  return (
    <>
      <div className={b.topbar}>
        <h1 className="display-3">{heading}</h1>
        {status !== "draft" && <div><Link href={`${page}/bookings`} className="btn solid sm">See bookings</Link></div>}
      </div>

      {todo.length > 0 && (
        <section className={site.todo}><h2>Before you can put it on sale</h2><ul>{todo.map(([text, tab]) => <li key={tab}>{text}<Link className={tix.link} href={`${page}?tab=${tab}`}>Add</Link></li>)}</ul></section>
      )}

      {(slots.length > 0 || ticketTypes.length > 0) && (
        <section className={ev.house} aria-label="Bookings at a glance">
          <Room capacity={sum((s) => s.capacity)} people={people} fresh={fresh} aside={sum((s) => s.held)} asideName="Paying now" />
          <div className={ev.types}>
            <header><h2>Tickets sold</h2><Link className={tix.link} href={`${page}?tab=tickets`}>{open ? "Edit tickets" : "See tickets"}</Link></header>
            {ticketTypes.length ? <ul>{ticketTypes.map((t) => {
              const total = t.quantity === null ? 0 : t.quantity * slots.length;
              return (
                <li key={t.id}>
                  <h3>{t.name}</h3><p>{formatInr(t.price)}</p>
                  {total > 0 && <span className={ev.bar}><i style={{ width: `${Math.min(100, (t.sold / total) * 100)}%` }} /></span>}
                  <p>{n(t.sold)}{total > 0 && ` of ${n(total)}`} sold</p><p>{formatInr(t.revenue)}</p>
                </li>
              );
            })}</ul> : <p className={b.note}>No tickets yet.</p>}
          </div>
          <dl className={ev.sums}>
            <div><dt>Ticket sales</dt><dd>{formatInr(sum((s) => s.revenue))}</dd><dd>{fee > 0 ? `Plus ${formatInr(fee)} payment fee` : "Before Razorpay fees"}</dd></div>
            <div><dt>Arrived</dt><dd>{n(sum((s) => s.arrived))}</dd><dd>of {n(people)} people booked</dd></div>
            <div><dt>Refunds to send</dt><dd>{due.length ? formatInr(due.reduce((x, y) => x + y.total, 0)) : "None"}</dd><dd>{due.length ? <Link className={tix.link} href={`${page}/bookings`}>See who is waiting</Link> : "Nobody is waiting for money"}</dd></div>
          </dl>
        </section>
      )}

      <div className={`${ev.pair} ${site.pair}`}>
        <section>
          <header><h2>Dates</h2><Link className={tix.link} href={`${page}?tab=dates`}>{open ? "Edit dates" : "See dates"}</Link></header>
          {slots.length ? <ul>{slots.map((s, i) => ({ ...s, at: all[i] })).filter((s) => !next || s.at >= next).slice(0, 5).map((s) => <li key={s.id}><div><strong>{showTime(s.at)}</strong><p>{formatInr(s.revenue)} in sales</p></div><div><strong>{n(s.sold)} of {n(s.capacity)}</strong><p>booked</p></div></li>)}</ul> : <p className={b.note}>No dates yet.</p>}
        </section>
        <section>
          <header><h2>Latest bookings</h2>{bookings.length > 0 && <Link className={tix.link} href={`${page}/bookings`}>See all</Link>}</header>
          {bookings.length ? <ul>{bookings.slice(0, 5).map((x) => <li key={x.id} data-off={x.status === "paid" ? undefined : ""}><div><strong>{x.name}</strong><p>{ticketsText(x.tickets)}</p></div><div><strong>{formatInr(x.total)}</strong><p>{x.status === "paid" ? showTime(indiaAt(x.paidAt.getTime())) : x.status === "refunded" ? "Refunded" : "Refund due"}</p></div></li>)}</ul> : <p className={b.note}>No one has booked yet.</p>}
        </section>
      </div>

      {open && (
        <div className={site.last}>
          {status === "draft" ? (
            <Part id="sale" title="Put it on sale" text="Guests will see it on the Tavaro site and can book.">
              <ActionForm key="publish" action={act.publishAction} id={id} submit="Put on sale" small disabled={todo.length > 0} />
            </Part>
          ) : (
            <Part id="sale" title="Take it off sale" text="You can put it back at any time.">
              <p>This hides it from both websites and stops new bookings. Tickets already sold stay valid.</p>
              <ActionForm key="unpublish" action={act.unpublishAction} id={id} submit="Take off sale" small confirm={`Take ${event.title} off sale?\nNobody can book it until you put it back. Tickets already sold stay valid.`} />
            </Part>
          )}
          <Part id="cancel" title="Cancel the event" text="This can't be undone.">
            <p>All tickets stop working and every paid booking is listed as due a refund. Guests are not told automatically yet.</p>
            <div className={site.danger}><ActionForm action={act.cancelEventAction} id={id} submit="Cancel event" plain danger confirm={`Cancel ${event.title} for good?\nEvery ticket stops working and every paid booking becomes due a refund. Everyone with a booking gets an email. This can't be undone.`} /></div>
          </Part>
        </div>
      )}
    </>
  );
}

/* ---------- Answers ---------- */

async function Answers({ event, open }: Props) {
  return <EventAnswers id={event.id} title={event.title} open={open} questions={event.settings.questions} list={guestsOf(await listBookings(event.id))} />;
}

/* ---------- Dates ---------- */

function Dates({ event, open }: Props) {
  const { all, now } = datesOf(event);
  return (
    <>
      <div className={b.topbar}><h1 className="display-3">Dates</h1></div>
      {event.slots.length ? (
        <Paged className={site.dates}>{event.slots.map((s, i) => {
          const d = dateParts(all[i]);
          const name = showTime(all[i]);
          return (
            <li key={s.id} className={ev.house} data-past={all[i] <= now ? "" : undefined}>
              <header><strong>{d.day}</strong><h2>{d.month}<small>{d.weekday}, {d.time}</small></h2></header>
              <Room small capacity={s.capacity} people={s.sold} fresh={0} aside={s.held} />
              <p>{formatInr(s.revenue)} in sales, {n(s.arrived)} arrived{s.held > 0 && `, ${n(s.held)} paying now`}</p>
              {open && (
                <footer>
                  <ActionForm action={act.setCapacityAction} id={s.id} submit="Save" plain className={site.places}>
                    <label>Places<input name="capacity" type="number" min={1} required defaultValue={s.capacity} aria-label={`Places on ${name}`} /></label>
                  </ActionForm>
                  {s.sold || s.held ? <span>Has bookings, so it stays</span> : <ActionForm action={act.deleteSlotAction} id={s.id} submit="Delete" yes="Delete date" plain danger confirm={`Delete ${name}?`} />}
                </footer>
              )}
            </li>
          );
        })}</Paged>
      ) : <p className={b.note}>No dates yet. {open && "Add the first one below."}</p>}
      {open && (
        <div className={site.last}>
          <Part id="add" title="Add a date" text="Guests choose a date when they book. Times are India time.">
            <ActionForm action={act.addSlotAction} id={event.id} submit="Add date" small clear className={site.form}>
              <Field label="Date and time" name="startsAt" type="datetime-local" required />
              <Field label="Places" name="capacity" type="number" min={1} required hint="How many people can come" />
            </ActionForm>
          </Part>
        </div>
      )}
    </>
  );
}

/* ---------- Tickets ---------- */

function Tickets({ event, open }: Props) {
  const { next, all } = datesOf(event);
  return <LiveTickets event={event} open={open} start={next || all[0] || ""} />;
}

/* ---------- Details ---------- */

function Details({ event }: Props) {
  return <><div className={b.topbar}><h1 className="display-3">Event details</h1></div><EventForm event={event} /></>;
}
