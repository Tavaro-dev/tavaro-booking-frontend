"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import type { EventAdmin, GuestList as Saved } from "@tavaro/core/organizer";
import type { ListChange } from "@tavaro/core/rules";
import { sure } from "@tavaro/ui/sure";
import * as G from "@/lib/guests";
import { Paged } from "./Pages";
import { useLists } from "./PhoneBookings";
import { Box, changed } from "./Popup";
import { Head, Said, type Page } from "./screen";
import { Area, Field, Icon, Problem } from "./fields";
import ui from "./ui.module.css";
import popup from "./popup.module.css";
import styles from "./guests.module.css";

type Change = (x: ListChange) => Promise<string>; // what went wrong, or nothing

/** The lists of an event still being tried out, kept in this browser. */
export function GuestLists({ d, onChange, onGo }: Page) {
  const change: Change = async (x) => { onChange({ guests: { ...d.guests, lists: G.changeLists(d.guests.lists, x) } }); return ""; };
  return (
    <Lists lists={d.guests.lists} came={(g) => !!d.guests.arrived[`list/${g.id}`]} onChange={change} door="Your door team finds them under Check-in.">
      <button type="button" className={ui.link} onClick={() => onGo("guests", "checkin")}>Go to check-in</button>
    </Lists>
  );
}

/** The free lists of an event in the booking system, which the gate scanner uses. Paid ones are phone bookings, on the Bookings page. */
export function SiteGuestLists({ event, lists }: { event: EventAdmin; lists: Saved[] }) {
  const act = useLists(event.id);
  const free = lists.filter((l) => l.kind !== "paid");
  const inside = new Set(free.flatMap((l) => l.guests).filter((g) => g.arrived).map((g) => g.id));
  return (
    <Lists lists={free.map((l) => ({ ...l, limit: l.most === null ? "" : String(l.most) }))} came={(g) => inside.has(g.id)} onChange={async (x) => (await act(x)).error ?? ""} door="Gate staff find them by name in the scanner, under Guests.">
      {event.slots.length > 1 && "They can come on every date. "}
      For someone buying a ticket, <Link className={ui.link} href={`/events/${event.id}/bookings`}>add a booking</Link> instead.
    </Lists>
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
  const was = edit && lists.find((l) => l.id === edit.id);
  const problem = edit ? G.checkList(edit.name, edit.limit, lists, edit.id) : "";
  const inLimit = !!edit && !G.checkList(edit.name, "", lists, edit.id); // the name is fine, so it is about the number
  const shown = !!edit && (edit.name || edit.limit) ? problem : "";
  const start = () => setEdit({ id: "", name: "", limit: "" });
  return (
    <div className={ui.main}>
      <Head title="Guest lists" text="For press, artists, sponsors and friends. They come in free and don't use up tickets on sale.">{lists.length > 0 && <button type="button" className="btn solid sm" disabled={busy || lists.length >= G.MAX_LISTS} onClick={start}>New list</button>}</Head>
      <Said text={said} />
      {!lists.length && <section className={ui.blank}><Icon of="quantity" /><h2>No guest lists yet</h2><p>Make one for each group, then add their names. {door}</p><button type="button" className="btn solid sm" onClick={start}>Create a guest list</button></section>}
      {lists.map((l) => <List key={l.id} l={l} came={came} busy={busy} onEdit={() => setEdit({ id: l.id, name: l.name, limit: l.limit })} onDelete={() => remove(l)} onSave={save} onTry={() => setSaid("")} />)}
      {lists.length > 0 && <p className={ui.note}>{lists.reduce((n, l) => n + G.listPeople(l), 0)} people on guest lists. They come on top of your ticket numbers, so check the venue has room. {door} {children}</p>}
      {edit && (
        <Box title={edit.id ? "Edit guest list" : "New guest list"} typed={changed([was?.name ?? "", was?.limit ?? ""], [edit.name, edit.limit])} onClose={() => setEdit(null)}>
          <form className={popup.form} noValidate onSubmit={(e) => {
            e.preventDefault();
            if (problem || busy) return;
            const name = edit.name.trim();
            void save({ do: "save", id: edit.id, name, most: edit.limit.trim() ? Number(edit.limit) : null }, `${name} ${edit.id ? "saved" : "created. Now add its guests"}.`);
            setEdit(null);
          }}>
            <div><Field label="Name of the list" value={edit.name} max={60} set={(name) => setEdit({ ...edit, name })} placeholder="Press" error={!inLimit && shown} /></div>
            <div><Field label="Most people on it (optional)" number value={edit.limit} set={(limit) => setEdit({ ...edit, limit })} placeholder="No limit" error={inLimit && shown} /></div>
            <button type="submit" className="btn solid sm" disabled={!!problem}>{edit.id ? "Save list" : "Create list"}</button>
          </form>
        </Box>
      )}
    </div>
  );
}

function List({ l, came, busy, onEdit, onDelete, onSave, onTry }: { /** Takes away what was said about the last guest. */ onTry: () => void; l: G.GuestList; came: (g: G.Listed) => boolean; busy: boolean; onEdit: () => void; onDelete: () => void; onSave: (x: ListChange, text: string) => Promise<boolean> }) {
  const [f, setF] = useState({ name: "", email: "", plus: "" });
  const [[bad, at], setBad] = useState<[text: string, at?: "name" | "email" | "plus"]>([""]);
  const problemId = useId();
  const tie = (box: string) => (at === box ? { "aria-invalid": true, "aria-describedby": problemId } : {});
  const [paste, setPaste] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const n = G.listPeople(l);
  const add = async () => {
    if (busy) return;
    onTry();
    // The same reader as pasting, so both follow one set of rules. A comma in a name would split it.
    const extra = f.plus.trim() || "0";
    if (!/^\d+$/.test(extra)) return setBad(["Enter how many extra people as a number.", "plus"]);
    if (f.email.trim() && !f.email.includes("@")) return setBad(["The email isn't complete.", "email"]);
    const { guests, skipped: no } = G.readGuests([f.name.replace(/[,;\t]/g, " "), f.email, extra].join(","), l);
    if (!guests.length) return setBad(no[0] ? [`Not added: ${no[0].replace("Line 1: ", "")}.`] : ["Enter a name.", "name"]);
    setBad([""]);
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
    <section className={ui.card}>
      <div className={styles.listhead}><div><h2>{l.name}</h2><p className={ui.note}>{n}{l.limit && ` of ${l.limit}`} {n === 1 && !l.limit ? "person" : "people"}</p></div>
        <span className={ui.actions}><button type="button" className={ui.link} aria-label={`Paste many guests into ${l.name}`} onClick={() => { setPaste(""); setSkipped([]); }}>Paste many</button><button type="button" className={ui.link} aria-label={`Edit ${l.name}`} onClick={onEdit}>Edit</button><button type="button" className={ui.link} aria-label={`Delete ${l.name}`} onClick={onDelete}>Delete</button></span></div>
      {l.guests.length > 0 && (
        <Paged className={styles.names}>{l.guests.map((g) => (
          <li key={g.id}><span><strong>{g.name}{g.plus > 0 && ` + ${g.plus}`}</strong>{g.email && <small>{g.email}</small>}</span>
            {came(g) ? <span className={ui.note}>Arrived</span> : <button type="button" className={ui.link} aria-label={`Remove ${g.name}`} disabled={busy} onClick={() => onSave({ do: "remove", id: l.id, guest: g.id }, `${g.name} is off ${l.name}.`)}>Remove</button>}</li>
        ))}</Paged>
      )}
      <form className={styles.addrow} noValidate autoComplete="off" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Field label="Name" value={f.name} set={(name) => setF({ ...f, name })} {...tie("name")} />
        <Field label="Email (optional)" value={f.email} set={(email) => setF({ ...f, email })} {...tie("email")} />
        <Field label="Extra people" number value={f.plus} placeholder="0" set={(plus) => setF({ ...f, plus })} {...tie("plus")} />
        <button type="submit" className="btn outline sm" aria-label={`Add to ${l.name}`}>Add</button>
      </form>
      <Problem id={problemId} text={bad} />
      {paste !== null && (
        <Box title={`Add to ${l.name}`} typed={!!paste.trim()} onClose={() => setPaste(null)}>
          <form className={popup.form} onSubmit={(e) => { e.preventDefault(); addMany(); }}>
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
