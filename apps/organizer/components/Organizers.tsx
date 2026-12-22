"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { formatInr } from "@tavaro/ui/format";
import admin from "@tavaro/ui/admin.module.css";
import { sure } from "@tavaro/ui/sure";
import { downloadCsv } from "@/lib/csv";
import { ofDraft, type Row } from "@/lib/events";
import { newId } from "@/lib/guests";
import { shrink } from "@/lib/image";
import { slug } from "@/lib/sales";
import * as X from "@/lib/settings";
import { showTime } from "@/lib/tickets";
import { Said } from "./GuestPages";
import { Paged } from "./Pages";
import { Logo } from "./Settings";
import { Area, Field, Icon, Select } from "./TicketsStep";
import { FULL, useKept, useStored } from "./useKept";
import pass from "./account.module.css";
import b from "./builder.module.css";
import one from "./customers.module.css";
import ev from "./event.module.css";
import opt from "./options.module.css";
import set from "./settings.module.css";
import tix from "./tickets.module.css";
import styles from "./organizers.module.css";

const STATE = { draft: "Draft", published: "On sale", cancelled: "Cancelled" };
const count = (n: number) => (n ? `${n} ${n === 1 ? "event" : "events"}` : "No events yet");
const linksOf = (p: X.Profile): [text: string, href: string][] => [
  ...(p.website ? [[p.website.replace(/^https?:\/\//, ""), p.website] as [string, string]] : []),
  ...(p.instagram ? [[`@${p.instagram}`, `https://www.instagram.com/${p.instagram}`] as [string, string]] : []),
  ...(p.email ? [[p.email, `mailto:${p.email}`] as [string, string]] : []),
];

/** Everyone who runs events, and with `?id=` one of them. */
export function Organizers({ events }: { events: Row[] }) {
  const id = useSearchParams().get("id");
  const [kept, change] = useKept();
  const [s, setS] = useStored(X.loadSettings, X.saveSettings);
  const [form, setForm] = useState<X.Profile | null>(null);
  const [note, setSaid] = useState({ at: "", text: "" }); // a message stays on the page it was about
  const said = note.at === (id ?? "") ? note.text : "";
  const top = <div className={admin.head}><h1 className="display-3">Organizers<span className={admin.sample}>Saved in this browser</span></h1>{s && <button type="button" className="btn solid sm" onClick={() => setForm(X.newProfile())}>Add organizer</button>}</div>;
  if (!s || !kept) return id ? null : top;

  const mine = kept.d && ofDraft(kept.d, kept.now);
  const all = mine ? [...events, mine] : events;
  /** Works on what is stored now, so a change from another tab is kept. */
  const write = (to: (x: X.Settings) => X.Settings, text: string, at = id ?? "") => { try { setS(to(X.loadSettings())); setSaid({ at, text }); return true; } catch { setSaid({ at: id ?? "", text: FULL }); return false; } };
  const save = (p: X.Profile) => {
    const before = s.profiles.find((x) => x.id === p.id);
    const ok = write((x) => X.saveProfile(x, p), `${p.name} is saved.`);
    if (ok && before && before.name !== p.name && kept.d && X.runs(before, kept.d.pub.organizer)) change((d) => ({ ...d, pub: { ...d.pub, organizer: p.name } }), null); // the event keeps its organizer by name
    setForm(null);
  };
  const remove = async (p: X.Profile) => {
    const n = all.filter((e) => X.runs(p, e.by)).length;
    if (!(await sure(`Remove ${p.name}?\n${n ? `${n === 1 ? "Their event keeps" : `Their ${n} events keep`} the name, but guests won't see the logo or anything else about them. ` : ""}Their details will be deleted. This can't be undone.`, "Remove organizer", true))) return;
    if (write((x) => X.removeProfile(x, p.id), `${p.name} was removed.`, "")) window.history.replaceState(null, "", "/organizers");
  };
  const box = form && <OrganizerForm start={form} all={s.profiles} onSave={save} onClose={() => setForm(null)} />;

  const p = s.profiles.find((x) => x.id === id);
  if (p) return (
    <>
      <One p={p} events={all.filter((e) => X.runs(p, e.by))} main={s.main === p.id} said={said} onEdit={() => setForm(p)} onRemove={() => remove(p)} onMain={() => write((x) => ({ ...x, main: p.id }), `New events will start with ${p.name}.`)} />
      {box}
    </>
  );
  return (
    <>
      {top}
      <p className={styles.intro}>The people and companies who run events with you. Add each one once, then choose them when you build an event. They don&apos;t get a sign in, and guests still pay Tavaro.</p>
      <Said text={said} />
      <Paged className={set.passes}>
        {s.profiles.map((x) => (
          <li key={x.id} className={`${set.pass} ${styles.card}`}>
            <div>
              <div className={set.name}><Logo p={x} /><h2><Link href={`/organizers?id=${x.id}`}>{x.name}</Link></h2></div>
              <p>{x.bio || "Nothing about them yet."}</p>
            </div>
            <div><strong>{count(all.filter((e) => X.runs(x, e.by)).length)}</strong><span>{s.main === x.id ? "Used for new events" : x.person || x.phone}</span></div>
          </li>
        ))}
      </Paged>
      {box}
    </>
  );
}

function One({ p, events, main, said, onEdit, onRemove, onMain }: { p: X.Profile; events: Row[]; main: boolean; said: string; onEdit: () => void; onRemove: () => void; onMain: () => void }) {
  const sales = events.reduce((n, e) => n + e.revenue, 0);
  const booked = events.reduce((n, e) => n + e.sold, 0);
  const file = () => downloadCsv(`${slug(p.name) || "organizer"}-events.csv`, [["Organizer", "Event", "Status", "Date", "Booked", "Places", "Sales (INR)"], ...events.map((e) => [p.name, e.title, STATE[e.status], e.start.replace("T", " "), e.sold, e.capacity, e.revenue / 100])]);
  const facts: [string, React.ReactNode][] = [
    ["Contact person", p.person], ["Phone", p.phone && <a href={`tel:${p.phone.replace(/[\s-]/g, "")}`}>{p.phone}</a>], ["Email", p.mail && <a href={`mailto:${p.mail}`}>{p.mail}</a>],
    ["Address", p.address], ["GST number", p.gstin], ["Notes", p.notes],
  ];
  const known = facts.filter(([, v]) => v);
  return (
    <div className={one.one}>
      <Link href="/organizers" className={b.back}>← All organizers</Link>
      <section className={`${pass.pass} ${one.pass}`}>
        <div className={pass.holder}>
          <div>
            <div className={styles.name}><Logo p={p} /><h1>{p.name}</h1></div>
            <p className={styles.bio}>{p.bio || "Nothing about them yet. Add a few words so guests know who runs the event."}</p>
          </div>
          {linksOf(p).length > 0 && <div className={one.reach}>{linksOf(p).map(([text, href]) => <a key={href} href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{text}</a>)}</div>}
        </div>
        <div className={pass.stub}>
          <h2>{formatInr(sales)}</h2>
          <ul><li>in sales from {events.length === 1 ? "1 event" : `${events.length} events`}</li><li>{booked.toLocaleString("en-IN")} {booked === 1 ? "place" : "places"} booked</li>{main && <li>New events start with this organizer</li>}</ul>
        </div>
      </section>
      <Said text={said} />
      <div className={styles.acts}>
        <button type="button" className="btn solid sm" onClick={onEdit}>Edit details</button>
        {!main && <button type="button" className={tix.link} onClick={onMain}>Use for new events</button>}
        {!main && <button type="button" className={tix.link} onClick={onRemove}>Remove</button>}
      </div>
      <div className={ev.pair}>
        <section>
          <header><h2>Events</h2>{events.length > 0 && <button type="button" className={tix.link} onClick={file}>Download</button>}</header>
          {events.length ? <Paged>{events.map((e) => (
            <li key={e.id} className={one.row}>
              <div><strong><Link href={e.href}>{e.title}</Link></strong><p>{e.start ? showTime(e.start) : "Date not set"}</p><p>{e.past && e.status === "published" ? "Over" : STATE[e.status]}{e.sample && ", sample bookings"}</p></div>
              <div><strong>{formatInr(e.revenue)}</strong><p>{e.sold.toLocaleString("en-IN")} of {e.capacity.toLocaleString("en-IN")} booked</p></div>
            </li>
          ))}</Paged> : <p className={styles.none}>No events yet. Choose {p.name} in the Organizer part of an event page. <Link className={tix.link} href="/events/build">Open the event page</Link></p>}
        </section>
        <section>
          <header><h2>For your team only</h2></header>
          {known.length ? <dl className={styles.facts}>{known.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : <p className={styles.none}>No contact details yet. Add who to call, and their GST number if they have one. Guests never see these.</p>}
        </section>
      </div>
    </div>
  );
}

const PUBLIC = ["name", "website", "instagram", "email"];

function OrganizerForm({ start, all, onSave, onClose }: { start: X.Profile; all: X.Profile[]; onSave: (p: X.Profile) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [f, setF] = useState(start);
  const [tried, setTried] = useState(false);
  const [photo, setPhoto] = useState("");
  useEffect(() => { ref.current?.showModal(); }, []);
  const put = (part: Partial<X.Profile>) => setF((x) => ({ ...x, ...part }));
  const bad = X.checkProfile(f, all);
  const wrong = Object.keys(bad);
  const line = (k: Exclude<keyof X.Profile, "id" | "logo">, label: string, max: number, more: { hint?: string; placeholder?: string } = {}) => (
    <div data-of={k}><Field label={label} value={f[k]} max={max} set={(v) => put({ [k]: v })} {...more} />{tried && bad[k] && <p className={opt.warn}>{bad[k]}</p>}</div>
  );
  const pick = async (file?: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setPhoto("That image is over 5 MB. Choose a smaller one.");
    try { put({ logo: await shrink(file, 320) }); setPhoto(""); } catch { setPhoto("That image couldn't be opened. Use a JPEG or PNG."); }
  };
  const submit = () => {
    if (!wrong.length) return onSave(X.tidyProfile({ ...f, id: f.id || newId() }));
    setTried(true);
    const at = [...PUBLIC, "phone", "mail", "gstin"].find((k) => wrong.includes(k));
    ref.current?.querySelector<HTMLElement>(`[data-of="${at}"] input`)?.focus();
  };
  return (
    <dialog ref={ref} className={tix.side} onClose={onClose} aria-labelledby="organizer-form">
      <form noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <header><h2 id="organizer-form">{f.id ? "Edit organizer" : "Add an organizer"}</h2><button type="button" className={tix.close} aria-label="Close" onClick={() => ref.current?.close()}><Icon of="close" /></button></header>
        <div className={tix.fields}>
          <h3 className={styles.group}>What guests see</h3>
          <div className={set.pick}>
            <Logo p={f} />
            <label className={b.upload}>{f.logo ? "Change logo" : "Upload a logo"}<small>JPEG or PNG, up to 5 MB</small><input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} /></label>
            {f.logo && <button type="button" className={tix.link} onClick={() => put({ logo: "" })}>Remove logo</button>}
          </div>
          {photo && <p className={opt.warn} role="alert">{photo}</p>}
          {line("name", "Name", 60)}
          <Area label="About them" value={f.bio} max={300} set={(bio) => put({ bio })} placeholder="Who they are, and the kind of events they run." />
          {line("website", "Website", 200, { placeholder: "example.com" })}
          {line("instagram", "Instagram", 100, { placeholder: "@name" })}
          {line("email", "Email guests can write to", 100, { hint: "Leave it empty to hide it." })}
          <h3 className={styles.group}>For your team only<small>Guests never see this part.</small></h3>
          {line("person", "Contact person", 80)}
          {line("phone", "Phone", 20)}
          {line("mail", "Email", 100)}
          <Area label="Address" value={f.address} max={300} set={(address) => put({ address })} />
          {line("gstin", "GST number", 20, { hint: "For invoices between you and them." })}
          <Area label="Notes" value={f.notes} max={500} set={(notes) => put({ notes })} placeholder="What you agreed, or anything the team should know. Don't put bank details here." />
        </div>
        <footer><p role="alert">{tried && wrong.length > 0 ? (wrong.length === 1 ? "Fix one thing above to save." : `Fix ${wrong.length} things above to save.`) : ""}</p><button type="button" className="btn outline sm" onClick={() => ref.current?.close()}>Cancel</button><button type="submit" className="btn solid sm">Save organizer</button></footer>
      </form>
    </dialog>
  );
}

/** Chooses who runs an event, or adds someone new. The event keeps the name. */
export function EventOrganizer({ name, set: choose }: { name: string; set: (name: string) => void }) {
  const [s, setS] = useStored(X.loadSettings, X.saveSettings);
  const [form, setForm] = useState(false);
  const [bad, setBad] = useState("");
  if (!s) return null;
  const p = X.profileOf(s, name);
  const add = (x: X.Profile) => { try { setS(X.saveProfile(X.loadSettings(), x)); choose(x.name); setBad(""); } catch { setBad(FULL); } setForm(false); };
  return (
    <div className={styles.choose}>
      <Select label="Organized by" value={name} set={choose} options={[...new Set([...s.profiles.map((x) => x.name), name])].map((x) => [x, x || "Choose"])} />
      {name && <div className={set.by}><Logo p={p ?? { name, logo: "" }} /><div><strong>{name}</strong><p>{p ? p.bio || "Nothing about them yet, so guests only see the name." : "They were removed from your organizers, so guests only see the name."}</p></div></div>}
      <div className={styles.acts}>
        <button type="button" className="btn outline sm" onClick={() => setForm(true)}>Add a new organizer</button>
        {p && <Link className={tix.link} href={`/organizers?id=${p.id}`}>See their details</Link>}
      </div>
      {bad && <p className={opt.warn} role="alert">{bad}</p>}
      {form && <OrganizerForm start={X.newProfile()} all={s.profiles} onSave={add} onClose={() => setForm(false)} />}
    </div>
  );
}
