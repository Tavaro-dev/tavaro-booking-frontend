"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { EventAdmin, GuestList as Saved } from "@tavaro/core/organizer";
import type { ListChange } from "@tavaro/core/rules";
import { formatDate, formatInr, formatWhen } from "@tavaro/ui/format";
import { sure } from "@tavaro/ui/sure";
import { guestListsAction } from "@/app/actions";
import * as G from "@/lib/guests";
import type { Page } from "./GuestPages";
import { Head, Problem, Said } from "./GuestPages";
import { Paged } from "./Pages";
import { Box } from "./PublishStep";
import { Area, Field, Icon, Select } from "./TicketsStep";
import b from "./builder.module.css";
import tix from "./tickets.module.css";
import styles from "./guests.module.css";

type Change = (x: ListChange) => Promise<string>; // what went wrong, or nothing

/** The lists of an event still being tried out, kept in this browser. */
export function GuestLists({ d, onChange, onGo }: Page) {
  const change: Change = async (x) => { onChange({ guests: { ...d.guests, lists: G.changeLists(d.guests.lists, x) } }); return ""; };
  return (
    <Lists lists={d.guests.lists} came={(g) => !!d.guests.arrived[`list/${g.id}`]} onChange={change} door="Your door team finds them under Check-in.">
      <button type="button" className={tix.link} onClick={() => onGo("guests", "checkin")}>Go to check-in</button>
    </Lists>
  );
}

const STATUS: Record<NonNullable<Saved["status"]>, string> = { unpaid: "Unpaid", paid: "Paid", late: "Time ran out", cancelled: "Cancelled" };
const when = (iso: string | null | undefined) => (iso ? formatWhen(iso) : "");
const phoneOk = (v: string) => {
  const digits = v.replace(/\D/g, "").length;
  return /^\+?[\d\s().-]+$/.test(v.trim()) && digits >= 7 && digits <= 15;
};

/** The lists of an event in the booking system, which the gate scanner uses. */
export function SiteGuestLists({ event, lists, dates, slots, tickets }: { event: string; lists: Saved[]; dates: number; slots: EventAdmin["slots"]; tickets: EventAdmin["ticketTypes"] }) {
  const router = useRouter();
  const change = async (x: ListChange) => {
    const result = await guestListsAction(event, x).catch(() => ({ error: "Couldn't reach the booking system. Check your connection and try again." }));
    if (!result.error) router.refresh();
    return result;
  };
  const inside = new Set(lists.flatMap((l) => l.guests).filter((g) => g.arrived).map((g) => g.id));
  const free = lists.filter((l) => l.kind !== "paid");
  const paid = lists.filter((l) => l.kind === "paid");
  return (
    <LiveLists
      lists={free.map((l) => ({ ...l, limit: l.most === null ? "" : String(l.most) }))}
      paid={paid}
      slots={slots.filter((s) => s.startsAt.getTime() > Date.now())}
      tickets={tickets}
      came={(g) => inside.has(g.id)}
      onChange={change}
      door="Gate staff find them by name in the scanner, under Guests."
    >
      {dates > 1 && " Free lists can come on every date."}
    </LiveLists>
  );
}

type Act = (x: ListChange) => Promise<{ error?: string; ok?: string }>;
type Hold = NonNullable<Saved["holds"]>[number];
type PaidForm = { contactName: string; contactPhone: string; contactEmail: string; slotId: string; ticketTypeId: string; quantity: string; listed: string; price: string; payHours: string; collect: boolean };

const rupees = (minor: number) => String(minor / 100);
const emptyHold = (slots: EventAdmin["slots"], tickets: EventAdmin["ticketTypes"]): PaidForm => ({
  contactName: "", contactPhone: "", contactEmail: "", slotId: slots[0]?.id ?? "", ticketTypeId: tickets[0]?.id ?? "", quantity: "1", listed: tickets[0] ? rupees(tickets[0].price) : "", price: tickets[0] ? rupees(tickets[0].price) : "", payHours: "24", collect: false,
});
const holdsOf = (l: Saved): Hold[] => l.holds ?? [];

function LiveLists({ lists, paid, slots, tickets, came, door, children, onChange }: { lists: G.GuestList[]; paid: Saved[]; slots: EventAdmin["slots"]; tickets: EventAdmin["ticketTypes"]; came: (g: G.Listed) => boolean; door: string; children: ReactNode; onChange: Act }) {
  const [edit, setEdit] = useState<{ id: string; name: string; limit: string; kind: "free" | "paid" } | null>(null);
  const [adding, setAdding] = useState<Saved | null>(null);
  const [hold, setHold] = useState<PaidForm | null>(null);
  const [kind, setKind] = useState<"free" | "paid">("free");
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const [only, setOnly] = useState<"all" | NonNullable<Saved["status"]>>("all");
  const named = [...lists, ...paid.map((l) => ({ id: l.id, name: l.name, limit: "", guests: [] as G.Listed[] }))];
  const save = async (x: ListChange, text: string) => {
    setBusy(true);
    const result = await onChange(x);
    setBusy(false);
    setSaid(result.error || (result.ok && result.ok !== "Saved." ? `${text} Payment link: ${result.ok}` : text));
    return !result.error;
  };
  const start = () => { setKind("free"); setAdding(null); setHold(null); setEdit({ id: "", name: "", limit: "", kind: "free" }); };
  const close = () => { setEdit(null); setAdding(null); setHold(null); };
  const shown = paid.filter((l) => only === "all" || holdsOf(l).some((h) => h.status === only));
  const problem = edit ? G.checkList(edit.name, edit.kind === "paid" ? "" : edit.limit, named, edit.id) : "";
  const creating = !!edit && !edit.id;
  const addPerson = (l: Saved) => {
    setEdit(null);
    setAdding(l);
    setHold(emptyHold(slots, tickets));
  };
  const submitHold = async () => {
    if (!adding || !hold || busy) return;
    const price = hold.price.trim();
    const hours = Number(hold.payHours);
    const quantity = Number(hold.quantity);
    if (!hold.contactName.trim()) return setSaid("Enter the ticket hold name.");
    if (!phoneOk(hold.contactPhone)) return setSaid("Enter a full phone number.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(hold.contactEmail.trim())) return setSaid("Enter a full email address, like name@example.com.");
    if (!hold.slotId || !hold.ticketTypeId) return setSaid("Choose a date and select a ticket.");
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) return setSaid("Enter how many tickets, 1 or more.");
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(price)) return setSaid("Enter the agreed price in rupees, or 0 if it is free.");
    const unitPriceMinor = Math.round(Number(price) * 100);
    if (unitPriceMinor !== 0 && unitPriceMinor < 100) return setSaid("The price must be at least ₹1, or free.");
    if (!Number.isInteger(hours) || hours < 1 || hours > 168) return setSaid("Pay within must be from 1 to 168 hours.");
    const ok = await save({
      do: "paid",
      id: adding.id,
      contactName: hold.contactName.trim(),
      contactPhone: hold.contactPhone.trim(),
      contactEmail: hold.contactEmail.trim(),
      slotId: hold.slotId,
      ticketTypeId: hold.ticketTypeId,
      quantity,
      unitPriceMinor,
      payHours: hours,
      collect: hold.collect,
    }, hold.collect ? `${hold.contactName.trim()} is on ${adding.name} and marked as paid.` : `${hold.contactName.trim()} is on ${adding.name}. The payment link was emailed.`);
    if (ok) close();
  };
  return (
    <div className={b.main}>
      <Head title="Guest lists" text="Free lists are for press, artists, sponsors and friends. Paid lists are for people who booked by phone.">{(lists.length > 0 || paid.length > 0) && <button type="button" className="btn solid sm" disabled={busy || lists.length + paid.length >= G.MAX_LISTS} onClick={start}>New list</button>}</Head>
      <Said text={said} />
      {!lists.length && !paid.length && <section className={tix.blank}><Icon of="quantity" /><h2>No guest lists yet</h2><p>Name a list first, then add the people. {door}</p><button type="button" className="btn solid sm" onClick={start}>Create a guest list</button></section>}
      {paid.length > 0 && (
        <div className={b.pills} style={{ marginTop: 0 }} role="group" aria-label="Paid list status">
          {([["all", `All ${paid.length}`], ["unpaid", "Unpaid"], ["paid", "Paid"]] as const).map(([v, t]) => (
            <button key={v} type="button" className={b.pill} aria-pressed={only === v} data-on={only === v ? "" : undefined} onClick={() => setOnly(v)}>{t}</button>
          ))}
        </div>
      )}
      {shown.map((l) => (
        <PaidCard
          key={l.id}
          l={l}
          busy={busy}
          canAdd={!!slots.length && !!tickets.length}
          onSaid={setSaid}
          onSave={save}
          onAdd={() => addPerson(l)}
          onEdit={() => { setAdding(null); setHold(null); setEdit({ id: l.id, name: l.name, limit: "", kind: "paid" }); }}
          onDelete={async () => {
            const people = holdsOf(l);
            if (people.some((h) => h.status === "paid")) return setSaid(`${l.name} has a paid booking, so it stays.`);
            if (await sure(`Delete ${l.name}${people.length ? ` and its ${people.length} ${people.length === 1 ? "person" : "people"}` : ""}?\nThis can't be undone.`, "Delete list", true)) await save({ do: "delete", id: l.id }, `${l.name} deleted.`);
          }}
        />
      ))}
      {lists.map((l) => <List key={l.id} l={l} came={came} busy={busy} onEdit={() => { setAdding(null); setHold(null); setEdit({ id: l.id, name: l.name, limit: l.limit, kind: "free" }); }} onDelete={async () => { if (l.guests.some(came)) return setSaid(`Someone on ${l.name} has already arrived, so the list can't be deleted.`); if (await sure(`Delete ${l.name}${l.guests.length ? ` and its ${l.guests.length} ${l.guests.length === 1 ? "guest" : "guests"}` : ""}?\nThis can't be undone.`, "Delete list", true)) await save({ do: "delete", id: l.id }, `${l.name} deleted.`); }} onSave={async (x, text) => save(x, text)} />)}
      {(lists.length > 0 || paid.length > 0) && <p className={b.note}>{door}{children}</p>}
      {edit && (
        <Box title={edit.id ? "Edit guest list" : "New guest list"} onClose={close}>
          <form className={styles.form} noValidate onSubmit={(e) => {
            e.preventDefault();
            if (busy || problem) return;
            const name = edit.name.trim();
            const paidList = creating ? kind === "paid" : edit.kind === "paid";
            void save({ do: "save", id: edit.id, name, most: paidList || !edit.limit.trim() ? null : Number(edit.limit), ...(creating ? { kind } : {}) }, `${name} ${edit.id ? "saved" : paidList ? "created. Now add the people" : "created. Now add its guests"}.`).then((ok) => { if (ok) close(); });
          }}>
            {creating && <Select label="Kind of list" value={kind} set={(v) => { setKind(v as "free" | "paid"); setEdit({ ...edit, kind: v as "free" | "paid" }); }} options={[["free", "Free"], ["paid", "Paid"]]} />}
            <Field label="Name of the list" value={edit.name} max={60} set={(name) => setEdit({ ...edit, name })} placeholder={kind === "paid" || edit.kind === "paid" ? "Sunrise School" : "Press"} />
            {(creating ? kind === "free" : edit.kind === "free") && <Field label="Most people on it (optional)" number value={edit.limit} set={(limit) => setEdit({ ...edit, limit })} placeholder="No limit" />}
            <Problem text={edit.name || edit.limit ? problem : ""} />
            <button type="submit" className="btn solid sm" disabled={busy || !!problem}>{edit.id ? "Save list" : "Create list"}</button>
          </form>
        </Box>
      )}
      {adding && hold && (
        <Box title={`Add people to ${adding.name}`} onClose={close}>
          <form className={styles.form} noValidate onSubmit={(e) => { e.preventDefault(); void submitHold(); }}>
            <Field label="Ticket hold name" value={hold.contactName} max={100} set={(contactName) => setHold({ ...hold, contactName })} />
            <Field label="Phone" value={hold.contactPhone} set={(contactPhone) => setHold({ ...hold, contactPhone })} />
            <Field label="Email" value={hold.contactEmail} set={(contactEmail) => setHold({ ...hold, contactEmail })} hint="The payment link and the tickets go here." />
            {slots.length > 1 && <Select label="Date" value={hold.slotId} set={(slotId) => setHold({ ...hold, slotId })} options={slots.map((s) => [s.id, formatDate(s.startsAt.toISOString())])} />}
            {tickets.length > 0 && <Select label="Select ticket" value={hold.ticketTypeId} set={(ticketTypeId) => { const t = tickets.find((x) => x.id === ticketTypeId); const listed = t ? rupees(t.price) : hold.listed; setHold({ ...hold, ticketTypeId, listed, price: listed }); }} options={tickets.map((t) => [t.id, t.name])} />}
            <Field label="How many tickets" number value={hold.quantity} set={(quantity) => setHold({ ...hold, quantity })} />
            <Field label="Actual price of ticket, ₹" money value={hold.listed} set={() => undefined} disabled />
            <Field label="Agreed price for each, ₹" money value={hold.price} set={(price) => setHold({ ...hold, price })} />
            <Field label="Pay within, hours" number value={hold.payHours} set={(payHours) => setHold({ ...hold, payHours })} hint="The seats stay held for this long, and never past the start." />
            <Select label="Pay by" value={hold.collect ? "paid" : "link"} set={(v) => setHold({ ...hold, collect: v === "paid" })} options={[["link", "Send payment link"], ["paid", "Already paid"]]} />
            {!slots.length && <Problem text="There is no date still to come, so people can't be added." />}
            {!tickets.length && <Problem text="Add a ticket type before adding people." />}
            <button type="submit" className="btn solid sm" disabled={busy || !slots.length || !tickets.length}>Add people</button>
          </form>
        </Box>
      )}
    </div>
  );
}

function PaidCard({ l, busy, canAdd, onSaid, onSave, onAdd, onEdit, onDelete }: { l: Saved; busy: boolean; canAdd: boolean; onSaid: (text: string) => void; onSave: (x: ListChange, text: string) => Promise<boolean>; onAdd: () => void; onEdit: () => void; onDelete: () => void }) {
  const holds = holdsOf(l);
  const people = holds.reduce((n, h) => n + (h.quantity ?? 0), 0);
  return (
    <section className={b.card}>
      <div className={styles.listhead}>
        <div>
          <h2>{l.name}</h2>
          <p className={b.note}>{holds.length ? `${holds.length} ${holds.length === 1 ? "person" : "people"} · ${people} ${people === 1 ? "ticket" : "tickets"} · ${formatInr(holds.reduce((n, h) => n + h.total, 0))}` : "No people yet. Add them with the ticket they are holding."}</p>
        </div>
        <span className={tix.actions}>
          <button type="button" className={tix.link} aria-label={`Add people to ${l.name}`} disabled={busy || !canAdd} onClick={onAdd}>Add people</button>
          <button type="button" className={tix.link} aria-label={`Edit ${l.name}`} disabled={busy} onClick={onEdit}>Edit</button>
          <button type="button" className={tix.link} aria-label={`Delete ${l.name}`} disabled={busy} onClick={onDelete}>Delete</button>
        </span>
      </div>
      {holds.length > 0 && (
        <ul className={styles.names}>
          {holds.map((h) => {
            const status = h.status ?? "unpaid";
            const copy = async () => {
              if (!h.payUrl) return;
              try {
                await navigator.clipboard.writeText(h.payUrl);
                onSaid("Payment link copied.");
              } catch {
                onSaid("Copy the payment link from the list.");
              }
            };
            return (
              <li key={h.id}>
                <span>
                  <strong>{h.contactName}</strong>
                  <small>{h.quantity} {h.ticketName} · {formatInr(h.total)} · {STATUS[status]}{status === "unpaid" && h.payBy ? ` · Pay by ${when(h.payBy)}` : ""}{status === "paid" && h.paidAt ? ` · Paid ${when(h.paidAt)}` : ""}</small>
                  <small>{h.contactPhone} · {h.contactEmail}</small>
                  {status === "unpaid" && h.payUrl && <small>Payment link: {h.payUrl}</small>}
                </span>
                <span className={tix.actions}>
                  {status === "unpaid" && h.payUrl && <button type="button" className={tix.link} disabled={busy} onClick={() => void copy()}>Copy link</button>}
                  {status === "unpaid" && <button type="button" className={tix.link} disabled={busy} onClick={() => onSave({ do: "link", id: h.id }, "Payment link sent.")}>Send payment link</button>}
                  {status === "unpaid" && <button type="button" className={tix.link} disabled={busy} onClick={async () => { if (await sure(`Mark ${h.contactName} as paid?\nTickets will be issued and emailed.`, "Mark as paid")) await onSave({ do: "collect", id: h.id }, `${h.contactName} marked as paid.`); }}>Mark as paid</button>}
                  {status === "paid" && <button type="button" className={tix.link} disabled={busy} onClick={() => onSave({ do: "tickets", id: h.id }, `Tickets sent to ${h.contactEmail}.`)}>Send tickets</button>}
                  {(status === "unpaid" || status === "late") && <button type="button" className={tix.link} disabled={busy} onClick={async () => { if (await sure(`Cancel ${h.contactName}?\nThe held tickets go back on sale.`, "Cancel", true)) await onSave({ do: "cancel", id: h.id }, `${h.contactName} cancelled.`); }}>Cancel</button>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Lists({ lists, came, door, children, onChange }: { lists: G.GuestList[]; came: (g: G.Listed) => boolean; door: string; children: ReactNode; onChange: Change }) {
  const [edit, setEdit] = useState<{ id: string; name: string; limit: string } | null>(null);
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  /** Makes one change and says how it went. Returns whether it worked. */
  const save = async (x: ListChange, text: string) => {
    setBusy(true);
    const wrong = await onChange(x);
    setBusy(false);
    setSaid(wrong || text);
    return !wrong;
  };
  const remove = async (l: G.GuestList) => {
    if (l.guests.some(came)) return setSaid(`Someone on ${l.name} has already arrived, so the list can't be deleted.`);
    if (await sure(`Delete ${l.name}${l.guests.length ? ` and its ${l.guests.length} ${l.guests.length === 1 ? "guest" : "guests"}` : ""}?\nThis can't be undone.`, "Delete list", true)) await save({ do: "delete", id: l.id }, `${l.name} deleted.`);
  };
  const problem = edit ? G.checkList(edit.name, edit.limit, lists, edit.id) : "";
  const start = () => setEdit({ id: "", name: "", limit: "" });
  return (
    <div className={b.main}>
      <Head title="Guest lists" text="For press, artists, sponsors and friends. They come in free and don't use up tickets on sale.">{lists.length > 0 && <button type="button" className="btn solid sm" disabled={busy || lists.length >= G.MAX_LISTS} onClick={start}>New list</button>}</Head>
      <Said text={said} />
      {!lists.length && <section className={tix.blank}><Icon of="quantity" /><h2>No guest lists yet</h2><p>Make one for each group, then add their names. {door}</p><button type="button" className="btn solid sm" onClick={start}>Create a guest list</button></section>}
      {lists.map((l) => <List key={l.id} l={l} came={came} busy={busy} onEdit={() => setEdit({ id: l.id, name: l.name, limit: l.limit })} onDelete={() => remove(l)} onSave={save} />)}
      {lists.length > 0 && <p className={b.note}>{lists.reduce((n, l) => n + G.listPeople(l), 0)} people on guest lists. They come on top of your ticket numbers, so check the venue has room. {door} {children}</p>}
      {edit && (
        <Box title={edit.id ? "Edit guest list" : "New guest list"} onClose={() => setEdit(null)}>
          <form className={styles.form} noValidate onSubmit={(e) => {
            e.preventDefault();
            if (problem || busy) return;
            const name = edit.name.trim();
            void save({ do: "save", id: edit.id, name, most: edit.limit.trim() ? Number(edit.limit) : null }, `${name} ${edit.id ? "saved" : "created. Now add its guests"}.`);
            setEdit(null);
          }}>
            <Field label="Name of the list" value={edit.name} max={60} set={(name) => setEdit({ ...edit, name })} placeholder="Press" />
            <Field label="Most people on it (optional)" number value={edit.limit} set={(limit) => setEdit({ ...edit, limit })} placeholder="No limit" />
            <Problem text={edit.name || edit.limit ? problem : ""} />
            <button type="submit" className="btn solid sm" disabled={!!problem}>{edit.id ? "Save list" : "Create list"}</button>
          </form>
        </Box>
      )}
    </div>
  );
}

function List({ l, came, busy, onEdit, onDelete, onSave }: { l: G.GuestList; came: (g: G.Listed) => boolean; busy: boolean; onEdit: () => void; onDelete: () => void; onSave: (x: ListChange, text: string) => Promise<boolean> }) {
  const [f, setF] = useState({ name: "", email: "", plus: "" });
  const [bad, setBad] = useState("");
  const [paste, setPaste] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const n = G.listPeople(l);
  const add = async () => {
    if (busy) return;
    // The same reader as pasting, so both follow one set of rules. A comma in a name would split it.
    const extra = f.plus.trim() || "0";
    if (!/^\d+$/.test(extra)) return setBad("Enter how many extra people as a number.");
    if (f.email.trim() && !f.email.includes("@")) return setBad("The email isn't complete.");
    const { guests, skipped: no } = G.readGuests([f.name.replace(/[,;\t]/g, " "), f.email, extra].join(","), l);
    if (!guests.length) return setBad(no[0] ? `Not added: ${no[0].replace("Line 1: ", "")}.` : "Enter a name.");
    setBad("");
    if (await onSave({ do: "add", id: l.id, guests }, `${guests[0].name} is on ${l.name}.`)) setF({ name: "", email: "", plus: "" });
  };
  const addMany = async () => {
    if (busy) return;
    const { guests, skipped: no } = G.readGuests(paste ?? "", l);
    setSkipped(no);
    if (guests.length && !(await onSave({ do: "add", id: l.id, guests }, `${guests.length} added to ${l.name}.${no.length ? ` ${no.length} left out.` : ""}`))) return setSkipped(["Nothing was added. Close this to see why, then try again."]);
    if (!no.length) setPaste(null);
    else setPaste((paste ?? "").split(/\r?\n/).filter((_, i) => no.some((x) => x.startsWith(`Line ${i + 1}:`))).join("\n")); // only what still needs fixing
  };
  return (
    <section className={b.card}>
      <div className={styles.listhead}><div><h2>{l.name}</h2><p className={b.note}>{n}{l.limit && ` of ${l.limit}`} {n === 1 && !l.limit ? "person" : "people"}</p></div>
        <span className={tix.actions}><button type="button" className={tix.link} aria-label={`Paste many guests into ${l.name}`} onClick={() => { setPaste(""); setSkipped([]); }}>Paste many</button><button type="button" className={tix.link} aria-label={`Edit ${l.name}`} onClick={onEdit}>Edit</button><button type="button" className={tix.link} aria-label={`Delete ${l.name}`} onClick={onDelete}>Delete</button></span></div>
      {l.guests.length > 0 && (
        <Paged className={styles.names}>{l.guests.map((g) => (
          <li key={g.id}><span><strong>{g.name}{g.plus > 0 && ` + ${g.plus}`}</strong>{g.email && <small>{g.email}</small>}</span>
            {came(g) ? <span className={b.note}>Arrived</span> : <button type="button" className={tix.link} aria-label={`Remove ${g.name}`} disabled={busy} onClick={() => onSave({ do: "remove", id: l.id, guest: g.id }, `${g.name} is off ${l.name}.`)}>Remove</button>}</li>
        ))}</Paged>
      )}
      <form className={styles.addrow} noValidate autoComplete="off" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Field label="Name" value={f.name} set={(name) => setF({ ...f, name })} />
        <Field label="Email (optional)" value={f.email} set={(email) => setF({ ...f, email })} />
        <Field label="Extra people" number value={f.plus} placeholder="0" set={(plus) => setF({ ...f, plus })} />
        <button type="submit" className="btn outline sm">Add</button>
      </form>
      <Problem text={bad} />
      {paste !== null && (
        <Box title={`Add to ${l.name}`} onClose={() => setPaste(null)}>
          <form className={styles.form} onSubmit={(e) => { e.preventDefault(); addMany(); }}>
            <p>One guest on each line: name, email, extra people. Only the name is needed. You can copy rows straight from a spreadsheet.</p>
            <Area label="Guests" value={paste} max={10000} set={setPaste} placeholder={"Asha Rao, asha@example.com, 2\nRavi Kumar"} />
            {skipped.length > 0 && <div className={styles.left} role="alert"><strong>These were left out. Fix them and add again.</strong><ul>{skipped.map((x) => <li key={x}>{x.replace(/^Line \d+: /, "")}</li>)}</ul></div>}
            <button type="submit" className="btn solid sm" disabled={!paste.trim()}>Add guests</button>
          </form>
        </Box>
      )}
    </section>
  );
}
