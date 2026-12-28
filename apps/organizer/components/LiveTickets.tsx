"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { EventAdmin } from "@tavaro/core/organizer";
import { MAX_TICKETS } from "@tavaro/core/rules";
import { formatInr } from "@tavaro/ui/format";
import { ActionForm } from "@tavaro/ui/ActionForm";
import { deleteTicketTypeAction, saveLiveTicketAction } from "@/app/actions";
import { Said } from "./screen";
import { useSettings } from "./TeamSettings";
import type { Tax } from "@/lib/tax";
import * as T from "@/lib/tickets";
import { PickTicket } from "./TicketCards";
import { KINDS, TicketSide } from "./TicketSide";
import ui from "./ui.module.css";
import site from "./site.module.css";
import tix from "./tickets.module.css";

type LiveTicket = EventAdmin["ticketTypes"][number];

const n = (x: number) => x.toLocaleString("en-IN");

function sectionsOf(tickets: LiveTicket[]): T.Section[] {
  const seen = new Map<string, T.Section>();
  for (const ticket of tickets) {
    const name = ticket.rules.section.trim();
    if (name && !seen.has(name)) seen.set(name, { id: name, name, capacity: ticket.rules.places ? String(ticket.rules.places) : "" });
  }
  return [...seen.values()];
}

function fromLive(ticket: LiveTicket, taxed: boolean): T.Ticket {
  const rules = ticket.rules;
  return {
    ...T.newTicket(rules.donation ? "donation" : ticket.price === 0 ? "free" : "paid"),
    id: ticket.id,
    name: ticket.name,
    description: ticket.description,
    quantity: ticket.quantity == null ? "" : String(ticket.quantity),
    price: ticket.price ? String(ticket.price / 100) : "",
    admits: String(ticket.admits),
    section: rules.section,
    coverFee: !rules.fee,
    gst: taxed && rules.gst, // an event without GST charges it on none, whatever its tickets say
    from: rules.from,
    to: rules.to,
    showEnd: rules.showEnd,
    hidden: rules.hidden,
    min: String(rules.min || 1),
    max: String(rules.max || MAX_TICKETS),
  };
}

function toLive(ticket: T.Ticket, tax: Tax, sections: T.Section[], note: string) {
  const section = sections.find((row) => row.id === ticket.section);
  return {
    name: ticket.name.trim(),
    description: ticket.description.trim(),
    admits: ticket.admits,
    quantity: ticket.quantity,
    price: ticket.kind === "free" ? "0" : String(Number(ticket.price || 0)),
    rules: {
      key: ticket.id.slice(0, 40),
      donation: ticket.kind === "donation",
      hidden: ticket.hidden,
      fee: ticket.kind !== "free" && !ticket.coverFee,
      gst: tax.on && ticket.kind !== "free" && ticket.gst !== false,
      showEnd: ticket.showEnd,
      min: Number(ticket.min) || 1,
      max: Number(ticket.max) || MAX_TICKETS,
      from: ticket.from,
      to: ticket.to,
      section: section?.name ?? "",
      places: section?.capacity ? Number(section.capacity) : null,
      note,
    },
  };
}

/** Tickets already in the booking system, added and edited with the same form as the event builder. */
export function LiveTickets({ event, open, start }: { event: EventAdmin; open: boolean; start: string }) {
  const router = useRouter();
  const [panel, setPanel] = useState<T.Ticket | null>(null);
  const [said, setSaid] = useState("");
  const settings = useSettings();
  // The event keeps the GST it was published with. Without any, a ticket can still take on what Settings says.
  const taxed = (event.settings?.gstRate ?? 0) > 0;
  const tax: Tax = !taxed ? settings.tax : {
    on: true,
    gstin: event.settings?.gstin ?? "",
    name: "",
    rate: String(event.settings?.gstRate || 18),
    mode: event.settings?.gstMode ?? "add",
    exempt: !!event.settings?.gstExempt,
    all: true,
    to: [],
  };
  const tickets = event.ticketTypes.map((ticket) => fromLive(ticket, taxed));
  const sections = sectionsOf(event.ticketTypes);
  const setup: T.Setup = { ...T.EMPTY_SETUP, tickets, sections };
  const sold = Object.fromEntries(event.ticketTypes.map((ticket) => [ticket.id, ticket.sold]));
  const openNew = (kind: T.Kind) => setPanel({ ...T.newTicket(kind), gst: taxed, coverFee: kind !== "free" && settings.coverFee, name: kind === "paid" ? "" : T.newTicket(kind).name });

  const save = async (ticket: T.Ticket): Promise<T.Fix> => {
    const fix = T.checkTicket(ticket, setup, start);
    if (fix[0]) return fix;
    const gone = sold[ticket.id] ?? 0;
    if (gone > Number(ticket.quantity)) return [`${gone} of ${ticket.name} are already sold. Set a higher quantity.`, "quantity"];
    const existing = event.ticketTypes.find((row) => row.id === ticket.id);
    const result = await saveLiveTicketAction(event.id, existing ? ticket.id : "", toLive(ticket, tax, sections, existing?.rules.note ?? ""));
    if (result.error) return [result.error];
    setPanel(null);
    setSaid(`${ticket.name.trim()} is saved.${!taxed && tax.on && ticket.gst && ticket.kind !== "free" ? " Guests who book it now pay GST. Your other tickets stay as they were." : ""}`);
    router.refresh();
    return [""];
  };

  return (
    <>
      <div className={ui.topbar}>
        <h1 className="display-3">Tickets</h1>
        {open && tickets.length > 0 && <button type="button" className="btn solid sm" onClick={() => openNew("paid")}>Add ticket</button>}
      </div>

      <Said text={said} />

      {!tickets.length ? (
        open ? (
          <>
            <p className={ui.note}>Choose your first ticket. You can add more after it.</p>
            <div className={tix.picks}>
              {KINDS.map((kind) => (
                <PickTicket key={kind.kind} icon={kind.kind} title={kind.title} text={kind.text} onClick={() => openNew(kind.kind)} />
              ))}
            </div>
          </>
        ) : <p className={ui.note}>No tickets yet.</p>
      ) : (
        <ul className={tix.stubs}>{event.ticketTypes.map((ticket) => (
          <li key={ticket.id}>
            <div className={tix.ticket}>
              <div className={tix.body}>
                <h2>{ticket.name}</h2>
                {ticket.description && <p>{ticket.description}</p>}
                <ul className={tix.facts}><li>{n(ticket.sold)} sold</li><li>{formatInr(ticket.revenue)} in sales</li><li>{ticket.quantity === null ? "No limit" : `Up to ${n(ticket.quantity)} on each date`}</li></ul>
                {open && (
                  <div className={tix.tools}>
                    <span className={ui.actions}>
                      <button type="button" className={ui.link} aria-label={`Edit ${ticket.name}`} onClick={() => setPanel(fromLive(ticket, taxed))}>Edit</button>
                      {!ticket.used && <div className={site.danger}><ActionForm action={deleteTicketTypeAction} id={ticket.id} submit="Delete" yes="Delete ticket" plain danger confirm={`Delete ${ticket.name}?`} /></div>}
                    </span>
                    {ticket.used && <small className={ui.note}>Someone booked it, so it can&apos;t be deleted</small>}
                  </div>
                )}
              </div>
              <div className={tix.stub}><strong>{ticket.price ? formatInr(ticket.price) : "Free"}</strong><small>{ticket.admits === 1 ? "for 1 person" : `for ${ticket.admits} people`}</small></div>
            </div>
          </li>
        ))}</ul>
      )}

      {panel && <TicketSide ticket={panel} s={setup} start={start} tax={tax} onSave={save} onClose={() => setPanel(null)} />}
    </>
  );
}
