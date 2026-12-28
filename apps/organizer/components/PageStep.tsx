"use client";

import { useState, type FormEvent } from "react";
import { shrink } from "@/lib/image";
import type { Blocker } from "@/lib/publish";
import * as T from "@/lib/tickets";
import type { Draft } from "@/lib/draft";
import { EventDates } from "./EventDates";
import { EventOrganizer } from "./Organizers";
import { PartTop } from "./PartTop";
import { Field, Problem } from "./fields";
import ui from "./ui.module.css";
import boxes from "./fields.module.css";
import styles from "./page.module.css";

const AGES = ["All ages allowed", "18 and over", "21 and over", "Parent or guardian needed"];
const PARKING = ["Free parking", "Paid parking", "No parking options"];
const PLACES = [["venue", "At a venue"], ["online", "Online"], ["tba", "To be announced"]] as const;
const clock = (at: string) => T.showTime(`2027-01-01T${at}`).split(", ").at(-1);

/** Step 1 is four short pages. Which one is open is in the address, as `tab`. */
const PARTS = [
  { id: "", label: "Basics", title: "The basics", text: "The photo and words people see first.", at: ["cover", "title", "summary"] },
  { id: "when", label: "Date and time", title: "Date and time", text: "All times are India time.", at: ["when"] },
  { id: "where", label: "Place and organizer", title: "Place and organizer", text: "Where people should go, and who runs the event.", at: ["where", "organizer"] },
  { id: "more", label: "More details", title: "More details", text: "All of this is optional. Open only what your event needs.", at: [] as string[] },
];
/** The page that holds a box, by the box's id. */
export const partOf = (at = "") => (["about", "faqs"].includes(at) ? "more" : PARTS.find((p) => p.at.includes(at))?.id ?? "");
export const partsOf = (d: Draft, missing: Blocker[]) => PARTS.map(({ id, label, at }) => ({
  id, label, done: at.length ? !missing.some((m) => at.includes(m.at!)) : !!(d.overview.trim() || d.age || d.door || d.parking || d.faqs.length || d.lineup.length || d.agenda.length),
}));
/** Brings a box into view, opened and ready to type in. */
export const reveal = (id: string) => {
  const at = document.getElementById(id);
  if (at instanceof HTMLDetailsElement) at.open = true;
  at?.scrollIntoView({ block: "center" });
  (at?.matches("textarea") ? at : at?.querySelector<HTMLElement>("input, textarea, select"))?.focus({ preventScroll: true });
};

/** Step 1: what guests read on the event page. */
export function PageStep({ d, part, missing, onPart, onFix, onChange, onPreview, onNext }: {
  d: Draft; part: string; missing: Blocker[]; onPart: (part: string) => void; onFix: (at: string) => void;
  onChange: (part: Partial<Draft>) => void; onPreview: () => void; onNext: () => void;
}) {
  const [checked, setChecked] = useState<string[]>([]); // the pages someone tried to leave
  const [photo, setPhoto] = useState("");
  const [over, setOver] = useState(false);
  const i = Math.max(0, PARTS.findIndex((p) => p.id === part));
  const now = PARTS[i], after = PARTS[i + 1], before = PARTS[i - 1];
  const tried = checked.includes(now.id);
  const needed = missing.filter((m) => m.at !== "cover"); // the photo can wait until publishing
  const here = after ? needed.filter((m) => now.at.includes(m.at!)) : needed; // the last page looks at all of them
  const wrong = (at: string, now = tried) => (now ? needed.find((x) => x.at === at)?.text : undefined);
  const why = (at: string, now = tried) => <Problem id={`${at}-wrong`} text={wrong(at, now)} />;
  const tie = (at: string, now = tried) => (wrong(at, now) ? { "aria-invalid": true, "aria-describedby": `${at}-wrong` } : {});
  const placeTried = tried || (d.where === "online" && d.link.trim().length > 8);

  const pick = async (f?: File) => {
    if (!f) return;
    if (!/^image\/(jpeg|png)$/.test(f.type)) return setPhoto("Use a JPEG or PNG photo.");
    if (f.size > 5 * 1024 * 1024) return setPhoto("That photo is over 5 MB. Choose a smaller one.");
    try { onChange({ cover: await shrink(f) }); setPhoto(""); } catch { setPhoto("That photo couldn't be opened. Use a JPEG or PNG."); }
  };
  const next = () => {
    if (!here.length) return after ? onPart(after.id) : onNext();
    const at = here[0].at!;
    setChecked(after ? [...checked, now.id] : PARTS.map((p) => p.id));
    if (partOf(at) === now.id) reveal(at); else onFix(at);
  };

  return (
    <div className={`${ui.main} ${styles.page}`}>
      <PartTop title={now.title} text={now.text} parts={PARTS} now={now.id} onPart={onPart} onPreview={onPreview} />

      {now.id === "" && <section className={`${styles.card} ${styles.basics}`}>
        <div className={styles.words}>
          <label className={boxes.field}><span className={boxes.top}>Event title<i>{d.title.length}/80</i></span><textarea id="title" {...tie("title")} className={styles.title} rows={1} maxLength={80} value={d.title} placeholder="New Year's Eve Party" onChange={(e) => onChange({ title: e.target.value.replace(/\n/g, "") })} /></label>
          {why("title")}
          <label className={boxes.field}><span className={boxes.top}>Summary<i>{d.summary.length}/140</i></span><textarea id="summary" {...tie("summary")} className={styles.lede} rows={3} maxLength={140} value={d.summary} placeholder="One sentence that makes people want to come" onChange={(e) => onChange({ summary: e.target.value.replace(/\n/g, "") })} /></label>
          {why("summary")}
        </div>
        <div className={styles.photo}>
          <span>Cover photo</span>
          <div id="cover" className={styles.cover} data-on={d.cover ? "" : undefined} data-over={over ? "" : undefined} style={d.cover ? { backgroundImage: `url(${d.cover})` } : undefined}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); }}>
            <label className={styles.upload}>
              <input type="file" accept="image/jpeg,image/png" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
              {d.cover ? "Change photo" : "Add a cover photo"}
            </label>
            {d.cover ? <button type="button" className={styles.upload} onClick={() => onChange({ cover: "" })}>Remove</button> : <p>A wide JPEG or PNG, under 5 MB.<span> You can also drop it here.</span></p>}
          </div>
          <Problem text={photo} />
          {!d.cover && !photo && <p className={ui.note}>You can add it later, but you need one to publish.</p>}
        </div>
      </section>}

      {now.id === "when" && <section id="when" className={styles.card}>
        <EventDates d={d} onChange={onChange}>{why("when", tried || !!d.startDate)}</EventDates>
      </section>}

      {now.id === "where" && <div className={styles.two}>
        <section id="where" className={styles.card}>
          <h2>Place</h2>
          <Choices label="Where it happens" value={d.where} options={PLACES} set={(where) => onChange({ where })} />
          {d.where === "venue" && <label className={boxes.field}>Venue<input {...tie("where", placeTried)} value={d.place} placeholder="Tavaro Resorts, Kokapet" onChange={(e) => onChange({ place: e.target.value })} /></label>}
          {d.where === "online" && <label className={boxes.field}>Link to join<input {...tie("where", placeTried)} type="url" value={d.link} placeholder="https://" onChange={(e) => onChange({ link: e.target.value })} /></label>}
          {d.where === "tba" && <p className={ui.note}>Guests will see &ldquo;To be announced&rdquo;. Change this once you know the place.</p>}
          {why("where", placeTried)}
        </section>
        <section id="organizer" className={styles.card}>
          <h2>Organizer</h2>
          <EventOrganizer name={d.pub.organizer} set={(organizer) => onChange({ pub: { ...d.pub, organizer } })} error={wrong("organizer")} />
        </section>
      </div>}

      {now.id === "more" && <div className={styles.more}>
        <Fold id="about" title="About the event" text="What happens, what to wear, what is included" state={d.overview.trim() ? "Added" : ""} open>
          <label className={boxes.field}>What should people know?
            <textarea className={styles.long} rows={3} value={d.overview} placeholder="Doors open at 6 PM. Dress smart. Food and drinks are on sale all evening." onChange={(e) => onChange({ overview: e.target.value })} />
          </label>
        </Fold>
        <Fold id="age" title="Age, parking and doors" text="Answers people look for before they book" state={d.age || d.parking || d.door ? "Added" : ""}>
          <Choices label="Age" value={d.age} options={AGES.map((a) => [a, a] as const)} set={(age) => onChange({ age })} clear="" />
          <Choices label="Parking" value={d.parking} options={PARKING.map((a) => [a, a] as const)} set={(parking) => onChange({ parking })} clear="" />
          <div className={styles.short}><Field label="Doors open, minutes before the start" number value={d.door} set={(door) => onChange({ door: door.replace(/\D/g, "") })} placeholder="30" /></div>
        </Fold>
        <Fold id="faqs" title="Questions and answers" text="The things guests keep asking" state={added(d.faqs)}>
          <Adder button="Add question" fields={["Question", "Answer"]} rows={d.faqs.map((f) => [f.q, f.a])} onAdd={([q, a]) => onChange({ faqs: [...d.faqs, { q, a }] })} onRemove={(i) => onChange({ faqs: d.faqs.filter((_, j) => j !== i) })} />
        </Fold>
        <Fold id="lineup" title="Line-up" text="Who is performing or speaking" state={added(d.lineup)}>
          <Adder button="Add name" fields={["Name"]} rows={d.lineup.map((n) => [n])} onAdd={([n]) => onChange({ lineup: [...d.lineup, n] })} onRemove={(i) => onChange({ lineup: d.lineup.filter((_, j) => j !== i) })} />
        </Fold>
        <Fold id="agenda" title="Agenda" text="What happens when" state={added(d.agenda)}>
          <Adder button="Add to agenda" fields={["Time", "What happens"]} time rows={d.agenda.map((a) => [a.time, a.title])} onAdd={([time, title]) => onChange({ agenda: [...d.agenda, { time, title }] })} onRemove={(i) => onChange({ agenda: d.agenda.filter((_, j) => j !== i) })} />
        </Fold>
      </div>}

      <div className={ui.foot}>
        <p>{here.length ? <><strong>{here.length} {here.length === 1 ? "thing" : "things"} left {after ? "here" : "before tickets"}</strong>{here.map((m) => m.text).join(" ")}</> : <><strong>{after ? "This part is ready" : "Your page is ready"}</strong>{after ? `Next: ${after.label.toLowerCase()}.` : d.cover ? "Next, add your tickets." : "Next, add your tickets. You will need a cover photo before you publish."}</>}</p>
        <div className={styles.ways}>
          {before && <button type="button" className="btn outline sm" onClick={() => onPart(before.id)}>Back</button>}
          <button type="button" className="btn solid sm" onClick={next}>{after ? "Continue" : "Continue to tickets"}</button>
        </div>
      </div>
    </div>
  );
}

const added = (rows: unknown[]) => (rows.length ? `${rows.length} added` : "");

/** An optional part, folded away until it is needed. Opening one closes the last. */
function Fold({ id, title, text, state, open, children }: { id: string; title: string; text: string; state: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details id={id} name="more" open={open}>
      <summary><span><strong>{title}</strong><small>{text}</small></span>{state && <em>{state}</em>}</summary>
      <div>{children}</div>
    </details>
  );
}

/** One choice from a few. With `clear`, choosing the same one again empties it. */
function Choices<V extends string>({ label, value, options, set, clear }: { label: string; value: V; options: readonly (readonly [V, string])[]; set: (v: V) => void; clear?: V }) {
  return (
    <div className={styles.pick} role="group" aria-label={label}>
      <span aria-hidden="true">{label}</span>
      <div>{options.map(([v, text]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => set(value === v && clear !== undefined ? clear : v)}>{text}</button>)}</div>
    </div>
  );
}

/** A short list with its own boxes for adding one more. With `time`, the first box is a time. */
function Adder({ button, fields, rows, time, onAdd, onRemove }: { button: string; fields: string[]; rows: string[][]; time?: boolean; onAdd: (v: string[]) => void; onRemove: (i: number) => void }) {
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
    <div className={ui.adder}>
      {rows.length > 0 && <ul>{rows.map((r, i) => <li key={i}><span>{r.length > 1 && <strong>{time ? clock(r[0]) : r[0]}</strong>}{r.at(-1)}</span><button type="button" className={ui.link} aria-label={`Remove ${r.at(time ? 1 : 0)}`} onClick={() => onRemove(i)}>Remove</button></li>)}</ul>}
      <form onSubmit={add} data-time={time ? "" : undefined}>
        {fields.map((f, i) => <label key={f} className={boxes.field}>{f}<input type={time && i === 0 ? "time" : "text"} value={v[i]} onChange={(e) => setV(v.map((x, j) => (j === i ? e.target.value : x)))} /></label>)}
        <button type="submit" className="btn outline sm" disabled={!full}>{button}</button>
      </form>
    </div>
  );
}
