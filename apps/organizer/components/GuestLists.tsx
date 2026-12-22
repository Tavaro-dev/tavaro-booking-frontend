"use client";

import { useState } from "react";
import { sure } from "@tavaro/ui/sure";
import * as G from "@/lib/guests";
import type { Page } from "./GuestPages";
import { Head, Problem, Said } from "./GuestPages";
import { Paged } from "./Pages";
import { Box } from "./PublishStep";
import { Area, Field, Icon } from "./TicketsStep";
import b from "./builder.module.css";
import tix from "./tickets.module.css";
import styles from "./guests.module.css";

export function GuestLists({ d, onChange, onGo }: Page) {
  const lists = d.guests.lists;
  const [edit, setEdit] = useState<{ id: string; name: string; limit: string } | null>(null);
  const [said, setSaid] = useState("");
  const save = (next: G.GuestList[], text: string) => { onChange({ guests: { ...d.guests, lists: next } }); setSaid(text); };
  const came = (l: G.GuestList) => l.guests.filter((g) => d.guests.arrived[`list/${g.id}`]);
  const remove = async (l: G.GuestList) => {
    if (came(l).length) return setSaid(`Someone on ${l.name} has already arrived, so the list can't be deleted.`);
    if (await sure(`Delete ${l.name}${l.guests.length ? ` and its ${l.guests.length} ${l.guests.length === 1 ? "guest" : "guests"}` : ""}?\nThis can't be undone.`, "Delete list", true)) save(lists.filter((x) => x.id !== l.id), `${l.name} deleted.`);
  };
  const problem = edit ? G.checkList(edit.name, edit.limit, lists, edit.id) : "";
  const start = () => setEdit({ id: "", name: "", limit: "" });
  return (
    <div className={b.main}>
      <Head title="Guest lists" text="For press, artists, sponsors and friends. They come in free and don't use up tickets on sale.">{lists.length > 0 && <button type="button" className="btn solid sm" disabled={lists.length >= G.MAX_LISTS} onClick={start}>New list</button>}</Head>
      <Said text={said} />
      {!lists.length && <section className={tix.blank}><Icon of="quantity" /><h2>No guest lists yet</h2><p>Make one for each group, then add their names. Your door team finds them under Check-in.</p><button type="button" className="btn solid sm" onClick={start}>Create a guest list</button></section>}
      {lists.map((l) => <List key={l.id} l={l} arrived={d.guests.arrived} onEdit={() => setEdit({ id: l.id, name: l.name, limit: l.limit })} onDelete={() => remove(l)} onSave={(guests, text) => save(lists.map((x) => (x.id === l.id ? { ...l, guests } : x)), text)} />)}
      {lists.length > 0 && <p className={b.note}>{lists.reduce((n, l) => n + G.listPeople(l), 0)} people on guest lists. They come on top of your ticket numbers, so check the venue has room. <button type="button" className={tix.link} onClick={() => onGo("guests", "checkin")}>Go to check-in</button></p>}
      {edit && (
        <Box title={edit.id ? "Edit guest list" : "New guest list"} onClose={() => setEdit(null)}>
          <form className={styles.form} noValidate onSubmit={(e) => {
            e.preventDefault();
            if (problem) return;
            const x = { name: edit.name.trim(), limit: edit.limit.trim() };
            save(edit.id ? lists.map((l) => (l.id === edit.id ? { ...l, ...x } : l)) : [...lists, { id: G.newId(), ...x, guests: [] }], `${x.name} ${edit.id ? "saved" : "created. Now add its guests"}.`);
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

function List({ l, arrived, onEdit, onDelete, onSave }: { l: G.GuestList; arrived: G.Guests["arrived"]; onEdit: () => void; onDelete: () => void; onSave: (guests: G.Listed[], text: string) => void }) {
  const [f, setF] = useState({ name: "", email: "", plus: "" });
  const [bad, setBad] = useState("");
  const [paste, setPaste] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const n = G.listPeople(l);
  const add = () => {
    // The same reader as pasting, so both follow one set of rules. A comma in a name would split it.
    const extra = f.plus.trim() || "0";
    if (!/^\d+$/.test(extra)) return setBad("Enter how many extra people as a number.");
    if (f.email.trim() && !f.email.includes("@")) return setBad("The email isn't complete.");
    const { guests, skipped: no } = G.readGuests([f.name.replace(/[,;\t]/g, " "), f.email, extra].join(","), l);
    if (!guests.length) return setBad(no[0] ? `Not added: ${no[0].replace("Line 1: ", "")}.` : "Enter a name.");
    setBad("");
    setF({ name: "", email: "", plus: "" });
    onSave([...l.guests, ...guests], `${guests[0].name} is on ${l.name}.`);
  };
  const addMany = () => {
    const { guests, skipped: no } = G.readGuests(paste ?? "", l);
    setSkipped(no);
    if (guests.length) onSave([...l.guests, ...guests], `${guests.length} added to ${l.name}.${no.length ? ` ${no.length} left out.` : ""}`);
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
            {arrived[`list/${g.id}`] ? <span className={b.note}>Arrived</span> : <button type="button" className={tix.link} aria-label={`Remove ${g.name}`} onClick={() => onSave(l.guests.filter((x) => x.id !== g.id), `${g.name} is off ${l.name}.`)}>Remove</button>}</li>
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
