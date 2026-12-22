"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { shrink } from "@/lib/image";
import type { Blocker } from "@/lib/publish";
import * as T from "@/lib/tickets";
import type { Draft } from "./EventBuilder";
import { EventOrganizer } from "./Organizers";
import { Field, Part } from "./TicketsStep";
import b from "./builder.module.css";
import opt from "./options.module.css";
import tix from "./tickets.module.css";
import styles from "./page.module.css";

const AGES = ["All ages allowed", "18 and over", "21 and over", "Parent or guardian needed"];
const PARKING = ["Free parking", "Paid parking", "No parking options"];
const TYPES = [["single", "Happens once"], ["recurring", "Repeats, or runs over several days"]] as const;
const PLACES = [["venue", "At a venue"], ["online", "Online"], ["tba", "To be announced"]] as const;
const day = (at: string) => new Date(`${at}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const clock = (at: string) => T.showTime(`2027-01-01T${at}`).split(", ").at(-1);

/** The sections in order, for the menu on the left. The first four are needed before publishing. */
export const partsOf = (d: Draft, missing: Blocker[]) => {
  const ok = (...at: string[]) => !missing.some((m) => at.includes(m.at!));
  return [
    { id: "cover", label: "Photo", done: ok("cover") }, { id: "words", label: "Title and summary", done: ok("title", "summary") },
    { id: "when", label: "Date and time", done: ok("when") }, { id: "where", label: "Place", done: ok("where") }, { id: "organizer", label: "Organizer", done: ok("organizer") },
    { id: "about", label: "About the event", done: !!d.overview.trim() }, { id: "good", label: "Good to know", done: !!(d.age || d.door || d.parking || d.faqs.length) },
    { id: "extras", label: "Line-up and agenda", done: d.lineup.length + d.agenda.length > 0 },
  ];
};

/** Step 1. The top is written straight onto the page, the way guests will see it. `other` is a saved event this one would replace. */
export function PageStep({ d, missing, saved, other, onChange, onReplace, onPreview, onNext }: {
  d: Draft; missing: Blocker[]; saved: "" | "yes" | "full"; other: string | null;
  onChange: (part: Partial<Draft>) => void; onReplace: () => void; onPreview: () => void; onNext: () => void;
}) {
  const [tried, setTried] = useState(false);
  const [photo, setPhoto] = useState("");
  const [over, setOver] = useState(false);
  const needed = missing.filter((m) => m.at !== "cover"); // the photo can wait until publishing
  const why = (at: string, now = tried) => { const m = now && needed.find((x) => x.at === at); return m ? <p className={opt.warn} role="alert">{m.text}</p> : null; };

  const pick = async (f?: File) => {
    if (!f) return;
    if (!/^image\/(jpeg|png)$/.test(f.type)) return setPhoto("Use a JPEG or PNG photo.");
    if (f.size > 5 * 1024 * 1024) return setPhoto("That photo is over 5 MB. Choose a smaller one.");
    try { onChange({ cover: await shrink(f) }); setPhoto(""); } catch { setPhoto("That photo couldn't be opened. Use a JPEG or PNG."); }
  };
  const next = () => {
    if (!needed.length) return onNext();
    setTried(true);
    const at = document.getElementById(needed[0].at!);
    const box = at?.matches("textarea") ? at : at?.querySelector<HTMLElement>("input:not([type=file])");
    at?.scrollIntoView({ block: "center" });
    box?.focus({ preventScroll: true });
  };

  return (
    <div className={`${b.main} ${styles.page}`}>
      <div className={b.topbar}>
        <h1 className="display-3">Build your event page</h1>
        <div>
          <span className={b.note} role="status">{saved === "full" ? <span className={opt.warn}>This browser couldn&apos;t save. Free up some space.</span> : saved ? "Saved in this browser" : other === null && "Saves as you type"}</span>
          <button type="button" className="btn outline sm" onClick={onPreview}>Preview</button>
        </div>
      </div>

      {other !== null && (
        <section className={styles.other}>
          <p><strong>You already have an event: {other}</strong>Only one event can be kept in this browser for now, so this new one isn&apos;t being saved. Keeping it deletes the other one.</p>
          <div><Link className="btn solid sm" href="/events/build">Go back to {other.length > 24 ? "it" : other}</Link><button type="button" className={tix.link} onClick={onReplace}>Replace it with this one</button></div>
        </section>
      )}

      <div className={styles.sheet}>
        <div id="cover" className={styles.cover} data-on={d.cover ? "" : undefined} data-over={over ? "" : undefined} style={d.cover ? { backgroundImage: `url(${d.cover})` } : undefined}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); }}>
          <label className={styles.upload}>
            <input type="file" accept="image/jpeg,image/png" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
            {d.cover ? "Change photo" : "Add a cover photo"}
          </label>
          {d.cover ? <button type="button" className={styles.upload} onClick={() => onChange({ cover: "" })}>Remove</button> : <p>A wide JPEG or PNG, under 5 MB.<span> You can also drop it here.</span></p>}
        </div>
        {photo && <p className={`${opt.warn} ${styles.pad}`} role="alert">{photo}</p>}
        <div id="words" className={styles.words}>
          <label>Title<textarea id="title" className={styles.title} rows={1} maxLength={80} value={d.title} placeholder="Name your event" onChange={(e) => onChange({ title: e.target.value.replace(/\n/g, "") })} /></label>
          {why("title")}
          <label><span className={tix.top}>Summary<i>{d.summary.length}/140</i></span><textarea id="summary" className={styles.lede} rows={1} maxLength={140} value={d.summary} placeholder="One sentence that makes people want to come" onChange={(e) => onChange({ summary: e.target.value.replace(/\n/g, "") })} /></label>
          {why("summary")}
        </div>
      </div>

      <Part id="when" title="Date and time" text="All times are India time.">
        <Pick label="How often" value={d.type} options={TYPES} set={(type) => onChange({ type })} />
        <div className={styles.times}>
          <label className={b.field}>Starts<input type="date" value={d.startDate} onChange={(e) => onChange({ startDate: e.target.value })} /></label>
          <label className={b.field}>Start time<input type="time" value={d.startTime} onChange={(e) => onChange({ startTime: e.target.value })} /></label>
          <label className={b.field}>Ends<input type="date" value={d.endDate} min={d.startDate} onChange={(e) => onChange({ endDate: e.target.value })} /></label>
          <label className={b.field}>End time<input type="time" value={d.endTime} onChange={(e) => onChange({ endTime: e.target.value })} /></label>
        </div>
        {why("when", tried || !!d.startDate) ?? (d.startDate
          ? <p className={styles.read}>{day(d.startDate)}{d.startTime && `, ${clock(d.startTime)}`}{d.endDate && d.endDate !== d.startDate ? ` to ${day(d.endDate)}${d.endTime && `, ${clock(d.endTime)}`}` : d.endTime && ` to ${clock(d.endTime)}`}</p>
          : <p className={b.note}>Leave the end date empty if it ends the same day.</p>)}
      </Part>

      <Part id="where" title="Place" text="Where people should go.">
        <Pick label="Where it happens" value={d.where} options={PLACES} set={(where) => onChange({ where })} />
        {d.where === "venue" && <label className={b.field}>Venue<input value={d.place} placeholder="Tavaro Resorts, Kokapet" onChange={(e) => onChange({ place: e.target.value })} /></label>}
        {d.where === "online" && <label className={b.field}>Link to join<input type="url" value={d.link} placeholder="https://" onChange={(e) => onChange({ link: e.target.value })} /></label>}
        {d.where === "tba" && <p className={b.note}>Guests will see &ldquo;To be announced&rdquo;. Change this once you know the place.</p>}
        {why("where", tried || (d.where === "online" && d.link.trim().length > 8))}
      </Part>

      <Part id="organizer" title="Organizer" text="Who runs this event. Guests see it on the event page and the ticket.">
        <EventOrganizer name={d.pub.organizer} set={(organizer) => onChange({ pub: { ...d.pub, organizer } })} />
        {why("organizer")}
      </Part>

      <Part id="about" title="About the event" text="What happens, what to wear, what is included." optional>
        <label className={b.field}>What should people know?
          <textarea className={styles.long} rows={6} value={d.overview} placeholder="Doors open at 6 PM. Dress smart. Food and drinks are on sale all evening." onChange={(e) => onChange({ overview: e.target.value })} />
        </label>
      </Part>

      <Part id="good" title="Good to know" text="Answers people look for before they book." optional>
        <Pick label="Age" value={d.age} options={AGES.map((a) => [a, a] as const)} set={(age) => onChange({ age })} clear="" />
        <Pick label="Parking" value={d.parking} options={PARKING.map((a) => [a, a] as const)} set={(parking) => onChange({ parking })} clear="" />
        <div className={styles.short}><Field label="Doors open, minutes before the start" number value={d.door} set={(door) => onChange({ door: door.replace(/\D/g, "") })} placeholder="30" /></div>
        <Adder title="Questions and answers" button="Add question" fields={["Question", "Answer"]} rows={d.faqs.map((f) => [f.q, f.a])} onAdd={([q, a]) => onChange({ faqs: [...d.faqs, { q, a }] })} onRemove={(i) => onChange({ faqs: d.faqs.filter((_, j) => j !== i) })} />
      </Part>

      <Part id="extras" title="Line-up and agenda" text="Who is on, and when." optional>
        <Adder title="Line-up" button="Add name" fields={["Name"]} rows={d.lineup.map((n) => [n])} onAdd={([n]) => onChange({ lineup: [...d.lineup, n] })} onRemove={(i) => onChange({ lineup: d.lineup.filter((_, j) => j !== i) })} />
        <Adder title="Agenda" button="Add to agenda" fields={["Time", "What happens"]} time rows={d.agenda.map((a) => [a.time, a.title])} onAdd={([time, title]) => onChange({ agenda: [...d.agenda, { time, title }] })} onRemove={(i) => onChange({ agenda: d.agenda.filter((_, j) => j !== i) })} />
      </Part>

      <div className={styles.foot}>
        <p>{needed.length ? <><strong>{needed.length} {needed.length === 1 ? "thing" : "things"} left on this page</strong>{needed.map((m) => m.text).join(" ")}</> : <><strong>Your page is ready</strong>{d.cover ? "Next, add your tickets." : "Next, add your tickets. You will need a cover photo before you publish."}</>}</p>
        <button type="button" className="btn solid sm" onClick={next}>Continue to tickets</button>
      </div>
    </div>
  );
}

/** One choice from a few. With `clear`, choosing the same one again empties it. */
function Pick<V extends string>({ label, value, options, set, clear }: { label: string; value: V; options: readonly (readonly [V, string])[]; set: (v: V) => void; clear?: V }) {
  return (
    <div className={styles.pick} role="group" aria-label={label}>
      <span aria-hidden="true">{label}</span>
      <div>{options.map(([v, text]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => set(value === v && clear !== undefined ? clear : v)}>{text}</button>)}</div>
    </div>
  );
}

/** A short list with its own boxes for adding one more. With `time`, the first box is a time. */
function Adder({ title, button, fields, rows, time, onAdd, onRemove }: { title: string; button: string; fields: string[]; rows: string[][]; time?: boolean; onAdd: (v: string[]) => void; onRemove: (i: number) => void }) {
  const [v, setV] = useState(fields.map(() => ""));
  const full = v.every((x) => x.trim());
  const add = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!full) return;
    onAdd(v.map((x) => x.trim()));
    setV(fields.map(() => ""));
    e.currentTarget.querySelector("input")?.focus();
  };
  return (
    <div className={styles.adder}>
      <h3>{title}</h3>
      {rows.length > 0 && <ul>{rows.map((r, i) => <li key={i}><span>{r.length > 1 && <strong>{time ? clock(r[0]) : r[0]}</strong>}{r.at(-1)}</span><button type="button" className={tix.link} aria-label={`Remove ${r.at(time ? 1 : 0)}`} onClick={() => onRemove(i)}>Remove</button></li>)}</ul>}
      <form onSubmit={add} data-time={time ? "" : undefined}>
        {fields.map((f, i) => <label key={f} className={b.field}>{f}<input type={time && i === 0 ? "time" : "text"} value={v[i]} onChange={(e) => setV(v.map((x, j) => (j === i ? e.target.value : x)))} /></label>)}
        <button type="submit" className="btn outline sm" disabled={!full}>{button}</button>
      </form>
    </div>
  );
}
