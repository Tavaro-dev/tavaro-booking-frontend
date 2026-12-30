"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Icon } from "./TicketsStep";
import { formatInr } from "@tavaro/ui/format";
import { ticketsText, type Guest } from "@/lib/events";
import { paidByText } from "@/lib/phone";
import { showTime } from "@/lib/tickets";
import one from "./bookings.module.css";
import tix from "./tickets.module.css";

const STATUS = { paid: "Paid", refund_due: "Refund due", refunded: "Refunded", cancelled: "Cancelled" };

/** Everything one guest told us, and what they booked. */
export function GuestDetails({ x, event, onClose }: { x: Guest; event: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const address = [x.address, x.city, [x.state, x.postal].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const several = (question: string) => x.answers.some((a) => a.n > 0 && a.question === question);
  return (
    <dialog ref={ref} className={one.ticket} onClose={onClose} aria-labelledby="guest-name">
      <header>
        <button type="button" className={tix.close} aria-label="Close" onClick={() => ref.current?.close()}><Icon of="close" /></button>
        <p>{event}</p>
        <h2 id="guest-name">{x.name}</h2>
        <p>{ticketsText(x.tickets)}</p>
        <div><strong>{x.total ? formatInr(x.total) : "Free"}</strong><span>{STATUS[x.status]}<br />{x.code}</span></div>
      </header>
      <div className={one.under}>
        {x.answers.length > 0 && <Part title="Answers">{x.answers.map((a) => <Line key={`${a.id} ${a.n}`} name={several(a.question) ? `${a.question} (ticket ${a.n + 1})` : a.question}>{a.value}</Line>)}</Part>}
        <Part title="Contact">
          <Line name="Email">{x.email && <a href={`mailto:${x.email}`}>{x.email}</a>}</Line>
          <Line name="Phone">{x.phone && <a href={`tel:${x.phone}`}>{x.phone}</a>}</Line>
          <Line name="Billing address">{address}</Line>
        </Part>
        <Part title="Booking">
          <Line name="Coming on">{showTime(x.at)}</Line>
          {x.status === "paid" && <Line name="Arrived">{x.arrived} of {x.people}</Line>}
          <Line name="Booked">{showTime(x.paid)}</Line>
          {x.extras.map((e, i) => <Line key={i} name={e.name}>{e.count} at {e.price ? formatInr(e.price) : "no charge"}</Line>)}
          {x.discount > 0 && <Line name="Discount">{formatInr(x.discount)}</Line>}
          {x.fee > 0 && <Line name="Payment fee">{formatInr(x.fee)}</Line>}
          {x.paidBy && <Line name="Paid by">{paidByText(x.paidBy)}</Line>}
          {x.paidBy === "online" && x.paymentId && <Line name="Razorpay payment">{x.paymentId}</Line>}
        </Part>
      </div>
    </dialog>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => <section><h3>{title}</h3><dl>{children}</dl></section>;
const Line = ({ name, children }: { name: string; children: ReactNode }) => <div><dt>{name}</dt><dd>{children || "Not given"}</dd></div>;
