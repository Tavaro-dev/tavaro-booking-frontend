"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MAX_TICKETS } from "@tavaro/core/rules";
import * as X from "@/lib/tax";
import * as T from "@/lib/tickets";
import { changed, SidePanel } from "./Popup";
import { Area, Check, Field, Moment, Pair, Radios, Select, Switch, type Tied } from "./fields";
import ui from "./ui.module.css";
import popup from "./popup.module.css";
import styles from "./tickets.module.css";

/* The panel at the side, where one ticket, add-on, promotion or hold is changed. */

export type Panel = T.Item;
export const KINDS: { kind: T.Kind; title: string; text: string }[] = [
  { kind: "paid", title: "Paid", text: "A ticket people pay a set price for." },
  { kind: "free", title: "Free", text: "A ticket no one has to pay for." },
  { kind: "donation", title: "Pay what you want", text: "Guests choose the amount for their ticket." },
];
export const PROMOS: { kind: T.PromoKind; title: string; text: string }[] = [
  { kind: "code", title: "Promo code", text: "Share a code for a discount, or to unlock hidden tickets." },
  { kind: "standard", title: "Standard discount", text: "Every guest gets it. It shows on your event page." },
  { kind: "quantity", title: "Quantity discount", text: "Money off from the 3rd ticket on, or the 2nd, or the 5th. The ones before it stay full price." },
  { kind: "bxgy", title: "Buy more, pay less", text: "For example, get 4 tickets for the price of 3." },
];
export const promoTitle = (k: T.PromoKind) => PROMOS.find((p) => p.kind === k)!.title;

type Set = (part: object) => void;
/** Marks a box when it is one of those to fix. */
type At = (box: string) => Tied;
const Times = ({ from, to, set, at }: { from: string; to: string; set: Set; at: At }) => (
  <>
    <Moment {...at("from")} label="Sales start" value={from} set={(v) => set({ from: v })} hint="Empty means as soon as you publish." />
    <Moment {...at("to")} label="Sales end" value={to} set={(v) => set({ to: v })} hint={T.overNote(to, T.indiaNow()) || "Empty means when the event starts."} />
  </>
);
const PerOrder = ({ x, set, at }: { x: { min: string; max: string }; set: Set; at: At }) => (
  <Pair>
    <Field {...at("min")} label="Min per booking" number value={x.min} set={(min) => set({ min })} />
    <Field {...at("max")} label="Max per booking" number value={x.max} set={(max) => set({ max })} hint={`Up to ${MAX_TICKETS}`} />
  </Pair>
);

const TITLES: Record<Panel["is"], string> = {
  ticket: "Ticket",
  section: "Section",
  capacity: "Event capacity",
  addon: "Add-on",
  donation: "Donation",
  promo: "Promotion",
  hold: "Hold",
};

export function Side({
  panel,
  s,
  start,
  tax,
  onSave,
  onClose,
}: {
  panel: Panel;
  s: T.Setup;
  start: string;
  tax: X.Tax;
  onSave: (p: Panel) => T.Fix | Promise<T.Fix>;
  onClose: () => void;
}) {
  const [p, setP] = useState(panel);
  const [fix, setFix] = useState<T.Fix>([""]);
  const [error, ...boxes] = fix;
  const at: At = (box) => (boxes.includes(box) ? { "aria-invalid": true, "aria-describedby": "side-wrong" } : {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const box = fix.length > 1 && form.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    if (!box) return;
    box.closest("details")?.setAttribute("open", ""); // it may be under Advanced settings
    box.focus();
  }, [fix]);
  const [busy, setBusy] = useState(false);
  const old = [...s.tickets, ...s.sections, ...s.addons, ...s.donations, ...s.promos, ...s.holds].some(
    (x) => "id" in panel.x && x.id === panel.x.id,
  );
  const title = p.is === "promo" ? promoTitle(p.x.kind) : TITLES[p.is];
  const set = (part: object) => {
    setP((old) => ({ ...old, x: { ...old.x, ...part } }) as Panel);
    setFix([""]);
  };
  return (
    <SidePanel
      title={p.is === "capacity" ? title : `${old ? "Edit" : "New"} ${title.toLowerCase()}`}
      typed={changed(panel, p)}
      error={error}
      busy={busy}
      onSubmit={async (sent) => {
        form.current = sent;
        setBusy(true);
        setFix(await onSave(p));
        setBusy(false);
      }}
      onClose={onClose}
    >
      {p.is === "ticket" && <TicketFields x={p.x} s={s} tax={tax} set={set} at={at} />}
      {p.is === "section" && (
        <>
          <Field {...at("name")} label="Name" value={p.x.name} max={50} set={(name) => set({ name })} placeholder="Balcony" />
          <Field
            {...at("capacity")}
            label="Places"
            number
            value={p.x.capacity}
            set={(capacity) => set({ capacity })}
            hint="Every ticket type in this section draws from these places. Choose the section when you add or edit a ticket."
          />
        </>
      )}
      {p.is === "capacity" && (
        <>
          <p>The most people your event can take. Bookings stop when it is reached, even if some tickets are left.</p>
          <Field
            {...at("capacity")}
            label="People"
            number
            value={p.x.capacity}
            placeholder={String(T.places(s))}
            set={(capacity) => set({ capacity })}
            hint={`Leave empty to match your tickets: ${T.places(s)} people.`}
          />
          <Switch label="Email me when the event sells out" on={p.x.capacityAlert} set={(capacityAlert) => set({ capacityAlert })} />
        </>
      )}
      {p.is === "addon" && <AddonFields x={p.x} s={s} set={set} at={at} />}
      {p.is === "donation" && <DonationFields x={p.x} set={set} at={at} />}
      {p.is === "promo" && <PromoFields x={p.x} s={s} start={start} set={set} at={at} />}
      {p.is === "hold" && (
        <>
          <Field {...at("name")} label="Who is it for?" value={p.x.name} max={50} set={(name) => set({ name })} placeholder="Press" />
          <Select {...at("ticket")} label="Ticket" value={p.x.ticket} set={(ticket) => set({ ticket })} options={s.tickets.map((t) => [t.id, t.name])} />
          <Field
            {...at("count")}
            label="How many"
            number
            value={p.x.count}
            set={(count) => set({ count })}
            hint="These come off sale until you release the hold."
          />
        </>
      )}
    </SidePanel>
  );
}

/** The same ticket panel as the event builder, for a ticket already in the booking system. */
export function TicketSide({
  ticket,
  s,
  start,
  tax,
  onSave,
  onClose,
}: {
  ticket: T.Ticket;
  s: T.Setup;
  start: string;
  tax: X.Tax;
  onSave: (ticket: T.Ticket) => T.Fix | Promise<T.Fix>;
  onClose: () => void;
}) {
  return (
    <Side
      panel={{ is: "ticket", x: ticket }}
      s={s}
      start={start}
      tax={tax}
      onSave={(p) => (p.is === "ticket" ? onSave(p.x) : [""])}
      onClose={onClose}
    />
  );
}

function TicketFields({ x, s, tax, set, at }: { x: T.Ticket; s: T.Setup; tax: X.Tax; set: Set; at: At }) {
  const taxed = X.withTax(tax, { ...x, gst: x.gst !== false }, Number(x.price) || 0);
  return (
    <>
      <div className={ui.toggle} style={{ marginTop: 0 }} role="group" aria-label="Kind of ticket">
        {KINDS.map((k) => (
          <button key={k.kind} type="button" className={ui.tab} aria-pressed={x.kind === k.kind} onClick={() => set({ kind: k.kind })}>
            {k.title}
          </button>
        ))}
      </div>
      <Field {...at("name")} label="Name" value={x.name} max={50} set={(name) => set({ name })} placeholder="Early Bird" />
      <Pair>
        <Field {...at("quantity")} label="Quantity" number value={x.quantity} set={(quantity) => set({ quantity })} />
        {x.kind === "free" ? (
          <Field label="Price" value="Free" disabled set={() => {}} />
        ) : (
          <Field
            {...at("price")}
            label={x.kind === "paid" ? "Price, ₹" : "Lowest amount, ₹"}
            money
            value={x.price}
            set={(price) => set({ price })}
            placeholder={x.kind === "paid" ? "800" : "Any"}
          />
        )}
      </Pair>
      {x.kind !== "free" && (
        <Check
          label="I'll pay the Razorpay fee"
          hint="The guest pays the ticket price only. Leave this off to add the Razorpay fee at checkout."
          on={x.coverFee}
          set={(coverFee) => set({ coverFee })}
        />
      )}
      {x.kind !== "free" && <Switch label="Charge GST on this ticket" on={x.gst !== false} set={(gst) => set({ gst })} />}
      {x.kind !== "free" && tax.on && x.gst !== false && Number(x.price) > 0 && (
        <p className={ui.note}>
          {taxed.gst
            ? `${T.rupees(taxed.base)} + ${T.rupees(taxed.gst)} GST = ${T.rupees(taxed.total)}`
            : "GST is on for this event, but this ticket is not charged it."}
        </p>
      )}
      {x.kind !== "free" && !tax.on && (
        <p className={ui.note}>
          This ticket can have GST on. Turn GST on in <Link href="/settings?tab=payments">Settings, Payments</Link> to charge it. Guests will then
          see GST separately from the ticket price.
        </p>
      )}
      <Field
        {...at("admits")}
        label="People per ticket"
        number
        value={x.admits}
        set={(admits) => set({ admits })}
        hint="1 for a normal ticket, 2 for a couple pass, more for a group or table."
      />
      {s.sections.length > 0 && (
        <Select
          label="Section"
          value={x.section}
          set={(section) => set({ section })}
          options={[["", "No section"], ...s.sections.map((y): [string, string] => [y.id, y.name])]}
        />
      )}
      <Times from={x.from} to={x.to} set={set} at={at} />
      <Switch label="Waitlist when sold out" on={x.waitlist} set={(waitlist) => set({ waitlist })} />
      <Switch label="Email me when this ticket sells out" on={x.alert} set={(alert) => set({ alert })} />
      <details className={popup.adv}>
        <summary>Advanced settings</summary>
        <div className={popup.body}>
          <Area
            label="Description"
            value={x.description}
            max={200}
            set={(description) => set({ description })}
            placeholder="What this ticket includes"
          />
          <Select
            label="Who can see it"
            value={x.hidden ? "1" : ""}
            set={(v) => set({ hidden: !!v })}
            options={[
              ["", "Everyone"],
              ["1", "Only guests with a promo code"],
            ]}
          />
          <PerOrder x={x} set={set} at={at} />
          <Select
            label="Where it is sold"
            value={x.channel}
            set={(channel) => set({ channel })}
            options={["Everywhere", "Online only", "At the door only"].map((c) => [c, c])}
          />
          <Check label="Show guests when sales end" on={x.showEnd} set={(showEnd) => set({ showEnd })} />
          <Check {...at("eticket")} label="E-ticket by email" on={x.eticket} set={(eticket) => set({ eticket })} />
          <Check {...at("pickup")} label="Collect at the venue" on={x.pickup} set={(pickup) => set({ pickup })} />
          <Field
            {...at("checkIn")}
            label="Check-in opens, minutes before start"
            number
            value={x.checkIn}
            set={(checkIn) => set({ checkIn })}
            placeholder="Any time"
            hint="Stops guests with this ticket from entering too early."
          />
        </div>
      </details>
    </>
  );
}

function AddonFields({ x, s, set, at }: { x: T.Addon; s: T.Setup; set: Set; at: At }) {
  return (
    <>
      <Field {...at("name")} label="Name" value={x.name} max={50} set={(name) => set({ name })} placeholder="Valet parking" />
      <Pair>
        <Field {...at("quantity")} label="Quantity" number value={x.quantity} set={(quantity) => set({ quantity })} />
        <Field {...at("price")} label="Price, ₹" money value={x.price} set={(price) => set({ price })} placeholder="Free" />
      </Pair>
      <Area label="Description" value={x.description} max={200} set={(description) => set({ description })} />
      <Select
        label="Who can buy it"
        value={x.needs}
        set={(needs) => set({ needs })}
        options={[["", "Anyone with a ticket"], ...s.tickets.map((t): [string, string] => [t.id, `Only with ${t.name}`])]}
      />
      <PerOrder x={x} set={set} at={at} />
      <Times from={x.from} to={x.to} set={set} at={at} />
      <Area
        label="Note for the confirmation email"
        value={x.note}
        max={300}
        set={(note) => set({ note })}
        placeholder="How to collect or use it"
      />
      <Check label="Hide it from guests for now" on={x.hidden} set={(hidden) => set({ hidden })} />
    </>
  );
}

function DonationFields({ x, set, at }: { x: T.Donation; set: Set; at: At }) {
  return (
    <>
      <p>Guests see this as a separate step when booking. It does not give entry to the event.</p>
      <Field {...at("name")} label="Name" value={x.name} max={40} set={(name) => set({ name })} />
      <Area
        label="Description"
        value={x.description}
        max={300}
        set={(description) => set({ description })}
        placeholder="What the donation supports"
      />
      <Radios
        label="Amount"
        value={x.mode}
        set={(mode) => set({ mode })}
        options={[
          ["fixed", "Set an amount", "Every donation is the same"],
          ["suggested", "Suggest an amount", "Guests can change it"],
        ]}
      />
      <Field
        {...at("amount")}
        label={x.mode === "fixed" ? "Amount, ₹" : "Suggested amount, ₹"}
        money
        value={x.amount}
        set={(amount) => set({ amount })}
        placeholder="500"
      />
      <Times from={x.from} to={x.to} set={set} at={at} />
    </>
  );
}

function PromoFields({ x, s, start, set, at }: { x: T.Promo; s: T.Setup; start: string; set: Set; at: At }) {
  const count = x.kind === "bxgy" ? Number(x.get) : x.kind === "quantity" ? Number(x.minTickets) : 1;
  const sample = s.tickets.find((t) => t.kind === "paid" && (x.all || x.to.includes(t.id)));
  const unlockOnly = x.kind === "code" && x.reveal && !x.off.trim();
  const [problem] = T.checkPromo({ ...x, name: "ok-" + x.id }, s, start); // the sums only make sense once the numbers do
  return (
    <>
      <Field
        {...at("name")}
        label={x.kind === "code" ? "Code" : "Name"}
        value={x.name}
        max={30}
        set={(name) => set({ name: x.kind === "code" ? name.toUpperCase() : name })}
        placeholder={x.kind === "code" ? "DIWALI20" : "Early booking"}
        hint={x.kind === "code" ? "Guests type this when booking." : "Only you see this name."}
      />
      {x.kind === "bxgy" ? (
        <>
          <div className={ui.pills} style={{ marginTop: 0 }}>
            {[
              ["3", "2"],
              ["4", "3"],
              ["5", "4"],
              ["6", "5"],
            ].map(([get, pay]) => (
              <button
                key={get}
                type="button"
                className={ui.pill}
                data-on={x.get === get && x.pay === pay ? "" : undefined}
                onClick={() => set({ get, pay })}
              >
                {get} for {pay}
              </button>
            ))}
          </div>
          <Pair>
            <Field {...at("get")} label="Tickets they get" number value={x.get} set={(get) => set({ get })} />
            <Field {...at("pay")} label="Tickets they pay for" number value={x.pay} set={(pay) => set({ pay })} />
          </Pair>
        </>
      ) : (
        <>
          {x.kind === "quantity" && <Field {...at("minTickets")} label="Money off from ticket number" number value={x.minTickets} set={(minTickets) => set({ minTickets })} hint="With 3, the first two tickets are full price. The 3rd and every one after it cost less." />}
          <Radios
            label="Discount"
            row
            value={x.unit}
            set={(unit) => set({ unit })}
            options={[
              ["percent", "Percent"],
              ["amount", "Rupees"],
            ]}
          />
          <Field {...at("off")} label={x.unit === "percent" ? "Percent off" : "Rupees off each ticket"} money value={x.off} set={(off) => set({ off })} />
          {x.unit === "percent" && (
            <div className={ui.pills} style={{ marginTop: 0 }}>
              {["5", "10", "15", "20", "50"].map((n) => (
                <button key={n} type="button" className={ui.pill} data-on={x.off === n ? "" : undefined} onClick={() => set({ off: n })}>
                  {n}%
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {sample && !unlockOnly && !problem && (
        <p className={styles.sum}>
          {sample.name}
          {count > 1 && `, ${count} tickets`}: <s>{T.rupees(Number(sample.price) * count)}</s>{" "}
          <strong>{T.rupees(T.totalWith(x, Number(sample.price), count))}</strong>
        </p>
      )}
      {x.kind === "code" && (
        <Check
          label="Show hidden tickets to guests with this code"
          hint="Leave the discount empty if the code should only unlock them."
          on={x.reveal}
          set={(reveal) => set({ reveal })}
        />
      )}
      <Radios
        label="Use it on"
        value={x.all ? "all" : "some"}
        set={(v) => set({ all: v === "all" })}
        options={[
          ["all", "All tickets"],
          ["some", "Only certain tickets"],
        ]}
      />
      {!x.all && (
        <div className={ui.nest}>
          {s.tickets.map((t) => (
            <Check
              {...at("to")}
              key={t.id}
              label={t.name}
              on={x.to.includes(t.id)}
              set={(on) => set({ to: on ? [...x.to, t.id] : x.to.filter((i) => i !== t.id) })}
            />
          ))}
        </div>
      )}
      <Field
        {...at("limit")}
        label="Ticket limit"
        number
        value={x.limit}
        set={(limit) => set({ limit })}
        placeholder="No limit"
        hint="How many tickets can be booked with it in total."
      />
      <Moment {...at("from")} label="Starts" value={x.from} set={(from) => set({ from })} hint="Empty means right away." />
      <Moment {...at("until")} label="Ends" value={x.until} set={(until) => set({ until })} hint="Empty means when ticket sales end." />
    </>
  );
}
