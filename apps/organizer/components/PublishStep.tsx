"use client";

import Link from "next/link";
import { sure } from "@tavaro/ui/sure";
import { useEffect, useRef, useState } from "react";
import { publishBuiltAction, takeOffSaleAction } from "@/app/actions";
import { forSale, markOf, notYet, siteStops, toSite } from "@/lib/connect";
import * as P from "@/lib/publish";
import { repeats, whenText } from "@/lib/dates";
import * as T from "@/lib/tickets";
import type { Draft } from "./EventBuilder";
import { Field, Icon, Moment, Part, Radios, Select, Switch } from "./TicketsStep";
import b from "./builder.module.css";
import page from "./page.module.css";
import tix from "./tickets.module.css";
import styles from "./publish.module.css";

const TYPES = ["Appearance or signing", "Camp, trip or retreat", "Class, training or workshop", "Concert or performance", "Conference", "Dinner or gala", "Festival or fair", "Game or competition", "Meeting or networking", "Party or social gathering", "Screening", "Seminar or talk", "Tour", "Tournament", "Other"];
// The same groups as the Experiences page on the Tavaro site.
const CATEGORIES = ["Social & Cultural", "Corporate", "Wellness", "The Golden Society"];
/** With the one it has now, when that was typed on the event's own page. */
const options = (list: string[], now: string) => [["", "Choose"], ...[...new Set([...list, now])].filter(Boolean).map((x) => [x, x])];
const jump = (id: string) => document.getElementById(id)?.scrollIntoView();
const bookingSite = process.env.NEXT_PUBLIC_BOOKING_URL || (process.env.NODE_ENV === "production" ? "https://tickets.tavaro.in" : "http://localhost:3001");
const ACCESS = { public: "Anyone can find it", link: "Only people with the link", password: "Only people with the password" };

export function PublishStep({ d, tab, onChange, onFix, onPreview, onClear }: { d: Draft; tab: string; onChange: (p: P.Publishing) => void; onFix: (step: P.Step, at?: string) => void; onPreview: () => void; onClear: () => void }) {
  const p = d.pub;
  const [now, setNow] = useState(T.indiaNow);
  const [asked, setAsked] = useState(false);
  const [box, setBox] = useState<"" | "confirm" | "done">("");
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const list = useRef<HTMLElement>(null);
  const loaded = !!d.title; // the saved event arrives after the first draw and moves things down
  useEffect(() => { if (tab === "refunds") jump("refunds"); }, [tab, loaded]);
  const set = (part: Partial<P.Publishing>) => { onChange({ ...p, ...part }); setSaid(""); };
  const stops = siteStops(d, now);
  const state = P.stateOf(p, now);
  const draft = state === "draft";
  const money = P.takesMoney(d);
  const each = repeats(d) && d.dates.length > 1;
  const by = each ? "" : P.refundBy(d);
  const sent = !draft && !!p.site;
  const changed = !stops.length && (!sent || p.sent !== markOf(d));
  const left = notYet(d);
  const price = P.fromPrice(d, now);
  const people = `${T.capacity(d.setup).toLocaleString("en-IN")} people${each ? " on each date" : ""}`;

  /** Checks again at this moment, so a page left open can't publish with a time that has passed. */
  const check = () => { const at = T.indiaNow(); setNow(at); return siteStops(d, at).length ? "" : at; };
  const ask = () => { setAsked(true); if (check()) setBox("confirm"); else requestAnimationFrame(() => { list.current?.focus({ preventScroll: true }); list.current?.scrollIntoView({ block: "center" }); }); };
  /** Runs one change in the booking system. Only when it worked does this browser's copy follow. */
  const send = async (work: () => Promise<{ error?: string } | null>) => {
    setBusy(true); setError("");
    const failed = await work().then((r) => r?.error, () => "Couldn't reach the booking system. Check your connection and try again.");
    setBusy(false); setError(failed ?? "");
    return !failed;
  };
  const publish = async () => {
    const at = check();
    if (!at) return setBox("");
    const update = sent;
    if (!(await send(async () => {
      const x = toSite(d), mark = markOf(d);
      const r = await publishBuiltAction(x, d.cover);
      // The same tickets as in x, in the same order. Real sales replace the sample ones.
      if (r?.saved) onChange({ ...p, liveAt: p.when === "later" ? p.at : (sent && p.liveAt) || at, site: r.saved.id, siteTickets: Object.fromEntries(forSale(d).map((t, i) => [t.id, r.saved!.tickets[i]])), sent: mark, sample: false });
      return r;
    }))) return;
    if (update) { setBox(""); setSaid("Updated. Guests see the changes now."); } else setBox("done");
  };
  const offSale = async () => {
    if (state === "published" && !(await sure(`Take "${d.title}" off sale?\nNo one can book it until you publish it again. Nothing you wrote is lost.`, "Take off sale"))) return;
    if (p.site && !(await send(() => takeOffSaleAction(p.site)))) return;
    set({ liveAt: "" });
    setSaid("Back to a draft. Nothing you wrote was lost.");
  };

  const tips: [text: string, step: P.Step, at?: string][] = [];
  if (!d.overview.trim()) tips.push(["Tell people what to expect", "page", "about"]);
  if (!d.faqs.length) tips.push(["Answer common questions before people ask", "page", "good"]);
  if (!d.setup.promos.length) tips.push(["A promo code to share", "tickets", "promotions"]);
  if (!d.setup.addons.length) tips.push(["Parking or food to go with the ticket", "tickets", "add-ons"]);

  return (
    <div className={b.main}>
      <div className={b.topbar}>
        <h1 className="display-3">{state === "scheduled" ? "Publishing is scheduled" : sent ? "Published" : "Publish your event"}</h1>
        <div><button type="button" className="btn outline sm" onClick={onPreview}>Preview</button></div>
      </div>

      <p className={tix.said} role="status" data-on={said ? "" : undefined}>{said}</p>

      <section className={styles.bill} aria-label="Your event at a glance">
        <div className={styles.photo} style={d.cover ? { backgroundImage: `url(${d.cover})` } : undefined}>{!d.cover && <button type="button" className={tix.link} onClick={() => onFix("page", "cover")}>Add a cover photo</button>}</div>
        <div className={styles.about}>
          <h2>{d.title.trim() || "Untitled event"}</h2>
          <p>{whenText(d, now)}<br />{d.where === "venue" ? d.place || "Place not set" : d.where === "online" ? "Online" : "Place to be announced"}</p>
          <p className={styles.price}>{price}, {people}</p>
          {!draft && (
            <span className={tix.actions}>
              {(sent || state === "scheduled") && <button type="button" className={tix.link} onClick={offSale} disabled={busy}>{state === "scheduled" ? "Cancel publishing" : "Take off sale"}</button>}
              <button type="button" className={tix.link} onClick={async () => { if (await sure(`Clear "${d.title}" and start a new event?\n${p.site ? "It stays in the booking system, where you can still change it from the Events page." : "It will be gone from this browser. This can't be undone."}`, "Clear and start new", true)) onClear(); }}>Start a new event</button>
            </span>
          )}
        </div>
        <dl className={styles.terms}>
          <div><dt>{sent && state !== "scheduled" ? "Went live" : "Goes live"}</dt><dd>{!sent && state !== "scheduled" ? (p.when === "now" ? "As soon as you publish" : p.at ? T.showTime(p.at) : "Time not set") : T.showTime(p.liveAt)}</dd></div>
          <div><dt>Who can see it</dt><dd>{ACCESS[p.access]}</dd></div>
          <div><dt>Refunds</dt><dd>{!money ? "Nothing to refund" : p.refunds === "no" ? "Not allowed" : by ? `Until ${T.showTime(by)}` : "Allowed"}</dd></div>
        </dl>
      </section>
      {!draft && !p.site && <p className={b.note}>This was a trial run in your browser. Guests can&apos;t see the event until you publish it to the booking pages.</p>}
      {error && box !== "confirm" && <p className={styles.wrong} role="alert">{error}</p>}

      {stops.length > 0 && (
        <section ref={list} tabIndex={-1} className={styles.stops} data-asked={asked || sent ? "" : undefined} aria-label="To do before publishing">
          <h2>{stops.length === 1 ? "One thing" : `${stops.length} things`} to do before you publish</h2>
          <ul>{stops.map((s) => <li key={s.text}><span>{s.text}</span><button type="button" className={tix.link} aria-label={`Fix: ${s.text}`} onClick={() => (s.step === "publish" ? jump(s.at!) : onFix(s.step, s.at))}>Fix</button></li>)}</ul>
        </section>
      )}

      <div>
        <Part id="find" title="Getting found" text="The right words bring the right people.">
          <div className={styles.pair}>
            <Select label="Type" value={p.kind} set={(kind) => set({ kind })} options={options(TYPES, p.kind)} />
            <Select label="Category" value={p.category} set={(category) => set({ category })} options={options(CATEGORIES, p.category)} />
          </div>
          <Tags tags={p.tags} set={(tags) => set({ tags })} />
          {p.access === "public" && <Switch label="Show it first on the Experiences page" on={p.pin} set={(pin) => set({ pin })} />}
        </Part>

        <Part id="access" title="Who can see it" text="You can change this at any time.">
          <div className={styles.quiet}><Radios label="Who can see it" value={p.access} set={(access) => set({ access })} options={[["public", "Everyone", "On the Tavaro site and in search engines"], ["link", "People with the link", "Only the people you send it to"], ["password", "People with the password", "They need the link and a password"]]} /></div>
          {p.access === "password" && <Field label="Event password" value={p.password} max={30} set={(password) => set({ password })} hint={p.kept?.password ? "Leave it empty to keep the password it has now." : "Share it with guests. Don't reuse a password of your own."} />}
        </Part>

        <Part id="refunds" title="Refunds" text={money ? "After the first paid booking, you can make these terms easier for guests, but not stricter." : "What guests can expect if plans change."}>
          {money ? <div className={styles.quiet}><RefundRules p={p} set={set} by={by} /></div> : <p className={b.note}>Nothing on this event costs money, so no refund policy is needed.</p>}
        </Part>

        {draft && (
          <Part id="time" title="When it goes live" text="All times are India time.">
            <div className={styles.quiet}><Radios label="When it goes live" value={p.when} set={(when) => set({ when })} options={[["now", "Now", "As soon as you press publish"], ["later", "Later", "At a date and time you choose"]]} /></div>
            {p.when === "later" && <Moment label="Publish on" value={p.at} set={(at) => set({ at })} hint="Ticket sales can't start before this." />}
          </Part>
        )}

        {tips.length > 0 && draft && (
          <Part id="tips" title="Worth adding" text="None of these stop you from publishing.">
            <ul className={styles.tips}>{tips.map(([text, step, at]) => <li key={text}><span>{text}</span><button type="button" className={tix.link} aria-label={`Add: ${text}`} onClick={() => onFix(step, at)}>Add</button></li>)}</ul>
          </Part>
        )}

        <div className={page.foot}>
          {sent && !stops.length ? <p><strong>{changed ? "Changes not sent" : state === "scheduled" ? `Goes live ${T.showTime(p.liveAt)}` : "Your event is live"}</strong>{changed ? "Guests still get the event as it was." : state === "scheduled" ? "Nobody can see it before then." : "Guests see exactly what is here."}</p>
          : stops.length ? <p><strong>{stops.length} {stops.length === 1 ? "thing" : "things"} left to do</strong>The list is at the top of this page.</p>
          : <p><strong>Ready to publish</strong>{p.when === "later" ? `It goes live ${T.showTime(p.at)}.` : "It goes live as soon as you confirm."}</p>}
          {sent && !stops.length && !changed ? <Link className="btn solid sm" href={`/events/${p.site}`}>Open event</Link>
          : <button type="button" className="btn solid sm" onClick={ask}>{sent ? "Send changes" : p.when === "later" ? "Schedule event" : "Publish now"}</button>}
        </div>
      </div>

      {box === "confirm" && (
        <Box title={sent ? "Send these changes?" : p.when === "later" ? "Schedule this event?" : "Publish this event?"} onClose={() => setBox("")}>
          <dl className={b.pfacts}>
            <div><dt>Event</dt><dd>{d.title}, {whenText(d, now)}</dd></div>
            <div><dt>Goes live</dt><dd>{p.when === "later" && p.at > now ? T.showTime(p.at) : "Right away"}</dd></div>
            <div><dt>Seen by</dt><dd>{ACCESS[p.access]}</dd></div>
            <div><dt>Tickets</dt><dd>{price}, {people}</dd></div>
            {money && <div><dt>Refunds</dt><dd>{p.refunds === "no" ? "Not allowed" : by ? `Until ${T.showTime(by)}` : "Allowed"}</dd></div>}
          </dl>
          {p.site && <p>This replaces the details, dates and tickets guests see, including anything changed on the event&apos;s own page.</p>}
          {left.length > 0 && <div className={styles.left}><p>Guests won&apos;t get these yet:</p><ul>{left.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          {error && <p className={styles.wrong} role="alert">{error}</p>}
          <button type="button" className="btn solid sm" onClick={publish} disabled={busy}>{busy ? "Sending…" : sent ? "Send changes" : p.when === "later" ? "Schedule event" : "Publish now"}</button>
        </Box>
      )}
      {box === "done" && (
        <Box title={state === "scheduled" ? "Successfully scheduled" : "Successfully created"} mark cheer onClose={() => setBox("")}>
          <p className={styles.cheer}>{d.title.trim() || "Your event"} is ready.</p>
          <p>{state === "scheduled" ? `Guests can see and book it from ${T.showTime(p.liveAt)}.` : p.access === "public" ? "It is on the booking pages now, and guests can book it. The Tavaro site shows it within a minute." : "Only people with the link can find it. Send them the address below."}</p>
          {p.access !== "public" && <p className={styles.link}>{bookingSite}/events/{p.site}</p>}
          <Link className="btn solid sm" href={`/events/${p.site}`}>Open event</Link>
        </Box>
      )}
    </div>
  );
}

function Tags({ tags, set }: { tags: string[]; set: (t: string[]) => void }) {
  const [typed, setTyped] = useState("");
  const add = () => { set(P.addTags(tags, typed)); setTyped(""); };
  const full = tags.length >= P.MAX_TAGS;
  return (
    <div className={styles.words}>
      <h3>Tags</h3>
      <p className={b.note}>Words people might search for: the music, the mood, the area.</p>
      {tags.length > 0 && <ul className={styles.tags}>{tags.map((t) => <li key={t}>{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => set(tags.filter((x) => x !== t))}><Icon of="close" /></button></li>)}</ul>}
      <form className={styles.add} onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Field label="Add a tag" value={typed} set={setTyped} disabled={full} placeholder={full ? "That's all ten" : "live music"} hint={`${tags.length} of ${P.MAX_TAGS}. Separate several with commas.`} />
        <button type="submit" className="btn outline sm" disabled={full || !typed.trim()}>Add</button>
      </form>
    </div>
  );
}

/** The refund choices, for one event or for every new one. `by` is the last moment to ask, once there is a date. */
export function RefundRules({ p, set, by = "" }: { p: Pick<P.Publishing, "refunds" | "refundDays" | "review">; set: (part: Partial<Pick<P.Publishing, "refunds" | "refundDays" | "review">>) => void; by?: string }) {
  return (
    <>
      <Radios label="Refund policy" value={p.refunds} set={(refunds) => set({ refunds })} options={[["yes", "Allow refunds", "Guests book with more confidence"], ["no", "No refunds", "You still owe refunds if you cancel the event"]]} />
      {p.refunds === "yes" && (
        <>
          <div>
            <Field label="Days before the event" number value={p.refundDays} set={(refundDays) => set({ refundDays })} hint={by ? `Guests can ask until ${T.showTime(by)}.` : "Guests can ask until this many days before the date they booked."} />
            <div className={b.pills}>{["1", "7", "30"].map((n) => <button key={n} type="button" className={b.pill} data-on={p.refundDays === n ? "" : undefined} onClick={() => set({ refundDays: n })}>{n === "1" ? "1 day" : `${n} days`}</button>)}</div>
          </div>
          <Radios label="When a guest asks in time" value={p.review} set={(review) => set({ review })} options={[["manual", "I'll review each request", "You approve or decline"], ["auto", "Refund automatically", "No action needed from you"]]} />
        </>
      )}
    </>
  );
}

/** `wide`: laid out by its own form, as a ticket with the stub on the right. */
export function Box({ title, mark, cheer, wide, onClose, children }: { title: string; mark?: boolean; cheer?: boolean; wide?: boolean; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className={styles.box} data-cheer={cheer ? "" : undefined} data-wide={wide ? "" : undefined} onClose={onClose} aria-labelledby="box-title">
      <button type="button" className={tix.close} aria-label="Close" onClick={() => ref.current?.close()}><Icon of="close" /></button>
      {cheer && <span className={styles.sparks} aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6, 7].map((n) => <i key={n} />)}</span>}
      {mark && <span className={styles.mark}><Icon of="free" /></span>}
      <h2 id="box-title">{title}</h2>
      {children}
    </dialog>
  );
}
