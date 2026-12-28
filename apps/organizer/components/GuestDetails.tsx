"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { ListChange } from "@tavaro/core/rules";
import { ActionForm } from "@tavaro/ui/ActionForm";
import { formatDate, formatInr, formatTime } from "@tavaro/ui/format";
import { sure } from "@tavaro/ui/sure";
import { cancelBookingAction, declineRefundAction, markRefundedAction, refundBookingAction, sendTicketsAction } from "@/app/actions";
import type { Hold } from "@/lib/bookings-page";
import { ticketsText, type Guest } from "@/lib/events";
import { paidByText, paidDirect, whatsapp } from "@/lib/phone";
import { indiaAt, showTime } from "@/lib/tickets";
import { MarkPaid, payText, useLists } from "./PhoneBookings";
import { useCan } from "./Me";
import { CloseIcon, Popup } from "./Popup";
import one from "./bookings.module.css";

/** A free booking was never paid. */
const statusOf = (x: Guest) => (x.refunding ? "Refund on its way" : x.refundAsk ? "Asked for a refund" : x.status === "paid" && !x.total ? "Booked" : STATUS[x.status]);
const STATUS = { paid: "Paid", refund_due: "Refund due", refunded: "Refunded", cancelled: "Cancelled", unfinished: "Didn't pay" };

/** One booking as a ticket: who and how much on top, what is known about it past the tear, and what to do at the foot. */
function Slip({ event, name, tickets, total, status, code, acts, wide, onClose, children }: { event: string; name: string; tickets: string; total: number; status: string; code: string; acts?: ReactNode; /** Room for its facts side by side. */ wide?: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Popup className={one.ticket} data-wide={wide ? "" : undefined} onClose={onClose} aria-labelledby="guest-name">
      <header>
        <CloseIcon />
        <p>{event}</p>
        <h2 id="guest-name">{name}</h2>
        <p>{ticketsText(tickets)}</p>
        <div><strong>{total ? formatInr(total) : "Free"}</strong><span>{status}<br />{code}</span></div>
      </header>
      <div className={one.under}>
        {children}
        {acts && <footer className={one.acts}>{acts}</footer>}
      </div>
    </Popup>
  );
}

/** What to write to someone who stopped before paying. */
const remindText = (x: Guest, event: string) => `Hi ${x.name}, you started booking ${ticketsText(x.tickets)} for ${event}, but the payment didn't go through. Would you still like to come?${x.bookUrl ? ` You can book here: ${x.bookUrl}` : ""}`;

/** Everything we know about a booking, in groups that sit side by side where there is room. The same in the list and in the pop-up, so nothing is only in one of them. */
export function Everything({ x, person = true }: { x: Guest; person?: boolean }) {
  const address = [x.address, x.city, [x.state, x.postal].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const several = (question: string) => x.answers.some((a) => a.n > 0 && a.question === question);
  const unfinished = x.status === "unfinished";
  return (
    <div className={one.facts}>
      <Facts title="Guest">
        <Line name="Phone">{x.phone && <a href={`tel:${x.phone}`}>{x.phone}</a>}</Line>
        <Line name="Email">{x.email && <a href={`mailto:${x.email}`}>{x.email}</a>}</Line>
        <Line name="Billing address">{address}</Line>
        {person && !unfinished && <Line name="Other bookings"><Link href={`/customers/${x.id}`}>See this customer</Link></Line>}
      </Facts>
      <Facts title="Tickets">
        <Line name="Coming on">{showTime(x.at)}</Line>
        <Line name="Tickets">{ticketsText(x.tickets)}</Line>
        <Line name="People">{x.people}</Line>
        {x.extras.map((e, i) => <Line key={i} name={e.name}>{e.count} at {e.price ? formatInr(e.price) : "no charge"}</Line>)}
      </Facts>
      <Facts title="Payment">
        <Line name="Total">{x.total ? formatInr(x.total) : "Free"}</Line>
        {x.offers.length > 0 && <Line name="Offer or code">{x.offers.map((o) => `${o.name}, on ${o.tickets} ${o.tickets === 1 ? "ticket" : "tickets"}`).join("\n")}</Line>}
        {x.discount > 0 && <Line name="Discount">{formatInr(x.discount)}</Line>}
        {x.fee > 0 && <Line name="Payment fee">{formatInr(x.fee)}</Line>}
        {x.gst > 0 && <Line name="GST in the total">{formatInr(x.gst)}</Line>}
        {x.paidBy && <Line name="Paid by">{paidByText(x.paidBy)}</Line>}
        <Line name={unfinished ? "Started" : "Booked"}>{showTime(x.paid)}</Line>
        <Line name="Booking number">{x.code}</Line>
        {x.paidBy === "online" && x.paymentId && <Line name="Razorpay payment">{x.paymentId}</Line>}
      </Facts>
      {x.answers.length > 0 && <Facts title="Answers">{x.answers.map((a) => <Line key={`${a.id} ${a.n}`} name={several(a.question) ? `${a.question} (ticket ${a.n + 1})` : a.question}>{a.value}</Line>)}</Facts>}
      {x.status === "paid" && (
        <Facts title="At the door">
          <Line name="Arrived">{x.arrived} of {x.people}</Line>
          {x.arrivals.map((a) => <Line key={a.position} name={`Ticket ${a.position}, ${a.ticket}`}>{showTime(indiaAt(Date.parse(a.at)))}{a.by && `\nLet in by ${a.by}`}</Line>)}
        </Facts>
      )}
    </div>
  );
}

/** Everything one guest told us, and what they booked. With `onDone` the team can act on it here, and `onDone` says what happened. */
export function GuestDetails({ x, event, person = true, onDone, onClose }: { x: Guest; event: string; /** Link to everything they booked. */ person?: boolean; onDone?: (text: string) => void; onClose: () => void }) {
  const direct = paidDirect(x.paidBy);
  const owed = x.status === "refund_due" && !x.refunding;
  const online = x.paidBy === "online"; // so Razorpay can send it back
  const [mayCancel, mayRefund] = [useCan("cancel"), useCan("refund")];
  return (
    <Slip
      wide event={event} name={x.name} tickets={x.tickets} total={x.total} status={statusOf(x)} code={x.code} onClose={onClose}
      acts={onDone && (x.status === "unfinished" ? <>
        {x.phone && <a className="btn solid sm" href={whatsapp(x.phone, remindText(x, event))} target="_blank" rel="noreferrer">WhatsApp</a>}
        {x.email && <a className="btn outline sm" href={`mailto:${x.email}?subject=${encodeURIComponent(`Your booking for ${event}`)}&body=${encodeURIComponent(remindText(x, event))}`}>Email</a>}
        {x.phone && <a className="btn outline sm" href={`tel:${x.phone}`}>Call</a>}
      </> : x.status === "paid" ? <>
        <ActionForm action={sendTicketsAction} id={x.id} submit="Send tickets again" plain onOk={() => onDone(`Tickets sent to ${x.email}.`)} confirm={`Send ${x.name} their tickets again?\nThey go to ${x.email}.`} />
        {x.refundAsk && mayRefund && <ActionForm action={declineRefundAction} id={x.id} submit="Decline refund" plain onOk={() => onDone(`${x.name} was told they can't have a refund.`)} confirm={`Decline ${x.name}'s refund?\nWe email them that this booking can't be refunded. Their tickets still work.`} />}
        {mayCancel && <ActionForm action={cancelBookingAction} id={x.id} submit="Cancel booking" plain danger className={one.stop} onOk={() => onDone(`${x.name}'s booking was cancelled.${x.total ? ` ${formatInr(x.total)} is now due as a refund.` : ""}`)} confirm={`Cancel ${x.name}'s booking?\nTheir tickets stop working${x.total ? ` and ${formatInr(x.total)} becomes due as a refund` : ""}. We'll email them that it's cancelled. This can't be undone.`} />}
      </> : owed && mayRefund && <>
        {online && <ActionForm action={refundBookingAction} id={x.id} submit="Send refund" small onOk={() => onDone(`${x.name}'s refund was sent.`)} confirm={`Send ${x.name} their money back?\nRazorpay returns ${formatInr(x.total)} to the way they paid. This can't be undone.`} />}
        <ActionForm action={markRefundedAction} id={x.id} submit="Mark refunded" small={!online} plain={online} onOk={() => onDone(`${x.name}'s booking is marked as refunded.`)} confirm={`Mark ${x.name}'s booking as refunded?\nOnly do this after sending ${formatInr(x.total)} back ${direct ? "to them yourself" : "in Razorpay"}. We'll email them that it's sent.`} />
      </>)}
    >
      {x.status === "unfinished" && <p className={one.tell}>They filled this in but didn&apos;t pay, so their tickets are back on sale. Only write to them about this booking: they haven&apos;t agreed to anything else.</p>}
      {x.refundAsk && <p className={one.tell} data-bad="">They asked for their money back on {showTime(indiaAt(Date.parse(x.refundAsk.at)))}{x.refundAsk.note ? `, and wrote: “${x.refundAsk.note}”` : "."} {onDone && "To give it, cancel the booking and then send the refund. If not, use Decline refund."}</p>}
      {x.ticketsUnsent && <p className={one.tell} data-bad="">The email with their tickets didn&apos;t go out.{onDone && " Use Send tickets again."}</p>}
      {owed && <p className={one.tell} data-bad="">{online && onDone && mayRefund ? `${formatInr(x.total)} is still to go back. Use Send refund, or mark it as refunded if you already sent it in Razorpay.` : <>Send {formatInr(x.total)} back {direct ? "to them yourself" : "in Razorpay"}{onDone && mayRefund && ", then mark it as refunded here"}.</>}</p>}
      {x.refunding && <p className={one.tell}>Razorpay is sending the money back. You don&apos;t need to do anything.</p>}
      <Everything x={x} person={person} />
    </Slip>
  );
}

/** Someone who still has to pay, with what the team can do next. */
export function HoldDetails({ h, onDone, onClose }: { h: Hold; onDone: (text: string) => void; onClose: () => void }) {
  const act = useLists(h.eventId);
  const [busy, setBusy] = useState(false);
  const [paying, setPaying] = useState(false);
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const save = async (x: ListChange, text: string, stay = false) => {
    setBusy(true);
    const { error } = await act(x);
    setBusy(false);
    if (error || stay) setSaid({ text: error || text, bad: !!error }); else onDone(text);
  };
  const copy = () => navigator.clipboard.writeText(h.payUrl).then(() => setSaid({ text: "Payment link copied." }), () => setSaid({ text: `Couldn't copy it. The payment link is ${h.payUrl}`, bad: true }));
  const unpaid = h.status === "unpaid";
  return (
    <Slip
      event={h.event} name={h.contactName} tickets={h.tickets || `${h.quantity} ${h.ticketName}`} total={h.total} status={unpaid ? "Waiting for payment" : "Time ran out"} code={unpaid ? (h.left?.text ?? "") : ""} onClose={onClose}
      acts={unpaid ? <>
        <button type="button" className="btn solid sm" disabled={busy} onClick={() => setPaying(true)}>Mark as paid</button>
        <button type="button" className={one.stop} disabled={busy} onClick={async () => { if (await sure(`Cancel ${h.contactName}'s booking?\nThe held tickets go back on sale and the payment link stops working.`, "Cancel booking", true)) await save({ do: "cancel", id: h.id }, `${h.contactName}'s booking was cancelled.`); }}>Cancel booking</button>
      </> : <button type="button" disabled={busy} onClick={() => save({ do: "cancel", id: h.id }, `${h.contactName} was removed.`)}>Remove from the list</button>}
    >
      <div role="status">{said && <p className={one.tell} data-bad={said.bad ? "" : undefined}>{said.text}</p>}</div>
      {!unpaid && <p className={one.tell}>They didn&apos;t pay in time, so these tickets are back on sale. To book them again, use Add booking.</p>}
      {unpaid && (
        <section>
          <h3>Send the payment link</h3>
          <div className={one.send}>
            {h.payUrl && <a href={whatsapp(h.contactPhone, payText(h.contactName, h.event, h.total, h.payUrl))} target="_blank" rel="noreferrer">WhatsApp</a>}
            <button type="button" disabled={busy} onClick={() => save({ do: "link", id: h.id }, `Payment link emailed to ${h.contactEmail}.`, true)}>Email</button>
            {h.payUrl && <button type="button" onClick={copy}>Copy link</button>}
          </div>
        </section>
      )}
      <Facts title="Booking">
        <Line name="Coming on">{showTime(h.at)}</Line>
        {unpaid && h.payBy && <Line name="Pay by">{formatDate(h.payBy)}, {formatTime(h.payBy)}</Line>}
        <Line name="Phone">{h.contactPhone && <a href={`tel:${h.contactPhone}`}>{h.contactPhone}</a>}</Line>
        <Line name="Email">{h.contactEmail && <a href={`mailto:${h.contactEmail}`}>{h.contactEmail}</a>}</Line>
      </Facts>
      {paying && <MarkPaid h={h} onClose={() => setPaying(false)} onPaid={(paidBy) => { setPaying(false); void save({ do: "collect", id: h.id, paidBy }, `${h.contactName} is marked as paid. Tickets were emailed to ${h.contactEmail}.`); }} />}
    </Slip>
  );
}

const Facts = ({ title, children }: { title: string; children: ReactNode }) => <section><h3>{title}</h3><dl>{children}</dl></section>;
const Line = ({ name, children }: { name: string; children: ReactNode }) => <div><dt>{name}</dt><dd>{children || "Not given"}</dd></div>;
