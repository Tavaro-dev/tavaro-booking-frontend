"use client";

import Link from "next/link";
import { sure } from "@tavaro/ui/sure";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Logo } from "./Settings";
import { useStored } from "./useKept";
import styles from "./builder.module.css";
import set from "./settings.module.css";
import tix from "./tickets.module.css";
import { EventDashboard } from "./EventDashboard";
import { GuestPages } from "./GuestPages";
import { OrderForm } from "./OrderForm";
import { PageStep, partsOf } from "./PageStep";
import { Changes, Confirmation, Waitlist } from "./OrderOptions";
import { OfflinePayments } from "./MoneyOptions";
import { OfflineBookings } from "./OfflineBookings";
import { Payments } from "./Payments";
import { PublishStep } from "./PublishStep";
import { Reports } from "./Reports";
import { TicketsStep } from "./TicketsStep";
import { EventMenu } from "./EventMenu";
import { comingDates, datesOf, dayName, lastStart, repeats, startOf, whenText } from "@/lib/dates";
import { EMPTY, KEY, loadDraft } from "@/lib/draft";
import { loadSettings, newDraft, profileOf, saveSettings } from "@/lib/settings";
import { busiest, type Guests } from "@/lib/guests";
import type { Options } from "@/lib/options";
import type { EventAdmin, EventSummary } from "@tavaro/core/organizer";
import { TEMPLATES } from "@/lib/templates";
import { fromSite, markOf, sameOnSite } from "@/lib/connect";
import { photoFrom } from "@/lib/image";
import * as P from "@/lib/publish";
import { waysOn, withTax } from "@/lib/tax";
import * as T from "@/lib/tickets";

// The draft is kept in this browser. Publishing sends it to the booking system; everything else here stays local until the backend has a place for it.
export type Draft = {
  title: string; summary: string; cover: string; type: "single" | "days" | "recurring";
  startDate: string; startTime: string; endDate: string; endTime: string; /** For an event that repeats: the days it is on, soonest first. */ dates: string[];
  where: "venue" | "online" | "tba"; place: string; link: string;
  overview: string; age: string; door: string; parking: string;
  faqs: { q: string; a: string }[]; lineup: string[]; agenda: { time: string; title: string }[]; setup: T.Setup; pub: P.Publishing; options: Options; guests: Guests;
};

/** `statuses`: every event in the booking system, so a draft published before opens as it is there now. `event`: the one to edit. */
export function EventBuilder({ template, event, statuses }: { template?: string; event?: EventAdmin; admin?: boolean; statuses: Record<string, EventSummary["status"]> }) {
  const [d, setD] = useState<Draft>({ ...EMPTY, ...(template ? TEMPLATES[template] : {}) });
  const [first] = useState(statuses); // publishing refreshes the page, and that must not read an older draft back in
  const [source] = useState(event); // the same goes for the event itself
  const [opening, setOpening] = useState(!!event); // nothing can be typed before it is here, or an empty event would be saved
  const [saved, setSaved] = useState<"" | "yes" | "full">("");
  const [other, setOther] = useState<string | null>(null); // a template must not write over a saved event until told to
  const [now, setNow] = useState(T.indiaNow);
  const query = useSearchParams();
  const [preview, setPreview] = useState(query.has("preview")); // the Events page links straight to it
  const tab = query.get("tab") ?? "";
  const asked = query.get("step"); // in the address, so Back and refresh work
  const step: P.Step = asked === "tax" ? "page" : P.STEPS.find((x) => x === asked) ?? "page";
  const latest = useRef(d);
  const part = useRef("");
  useEffect(() => { latest.current = d; }, [d]);
  useEffect(() => { if (asked === "tax") window.location.replace("/settings?tab=payments"); }, [asked]);

  const keep = (x: Draft) => {
    try { localStorage.setItem(KEY, JSON.stringify(x)); } catch { setSaved("full"); return; } // the browser's storage is full or turned off
    setSaved("yes");
    if (query.has("template")) window.history.replaceState(null, "", "/events/build"); // a refresh opens what was saved, not the template again
  };

  useEffect(() => {
    // A template starts a fresh page. The saved draft and settings are only known after hydration.
    const kept = loadDraft();
    if (kept?.pub.site && first[kept.pub.site] !== "published") kept.pub.liveAt = ""; // taken off sale or cancelled on its own page
    if (kept?.pub.site && !kept.pub.liveAt && first[kept.pub.site] === "published") kept.pub.liveAt = T.indiaNow();
    if (source) {
      let gone = false;
      photoFrom(source.imageId).then((cover) => {
        if (gone) return;
        const there = fromSite(source, loadSettings(), cover, T.indiaNow());
        const unsent = !!kept && (!kept.pub.liveAt || kept.pub.sent !== markOf(kept) || kept.setup.holds.length > 0);
        const mine = kept?.pub.site === source.id && (unsent || sameOnSite(kept, there)) ? kept : null; // it has more than the booking system keeps, or work not sent yet
        const x = mine ?? there;
        latest.current = x;
        setD(x);
        // An event opened this way before, with nothing left to send, can be opened again. Anything else is only in this browser.
        if (kept && kept.pub.site !== source.id && (unsent || !kept.pub.kept)) setOther(kept.title.trim() || "Untitled event"); else keep(x);
        setOpening(false);
      });
      return () => { gone = true; };
    }
    setD((!template && kept) || newDraft(loadSettings(), template ? TEMPLATES[template] : {}));
    setOther(template && kept ? kept.title.trim() || "Untitled event" : null);
  }, [template, first, source]); // eslint-disable-line react-hooks/exhaustive-deps -- `keep` is new on every draw

  const missing = P.blockers(d, now).filter((x) => x.step === "page");
  const ready = missing.every((x) => x.at === "cover");
  /** Works on the newest draft, because a photo can finish loading after more was typed. */
  const change = (part: Partial<Draft>) => { const x = { ...latest.current, ...part }; latest.current = x; setD(x); setNow(T.indiaNow()); if (other === null) keep(x); };
  const replace = async () => { if (!(await sure(`Delete ${other} and keep this event instead?\nThis can't be undone. If it is in the booking system, it stays there with its bookings.`, "Replace it", true))) return false; setOther(null); keep(latest.current); return true; };
  // Turning on one ticket's waitlist replaces the list for the whole event.
  const saveSetup = (setup: T.Setup) => {
    const { waitlist: w, tax, offline } = d.options;
    const kept = (ids: string[]) => ids.filter((x) => setup.tickets.some((t) => t.id === x)); // a deleted ticket must not count as chosen
    change({ setup, options: { ...d.options, tax: { ...tax, to: kept(tax.to) }, offline: { ...offline, to: kept(offline.to) }, waitlist: w.event && setup.tickets.some((t) => t.waitlist) ? { ...w, event: false } : w } });
  };
  const options = { d, onChange: (o: Options) => change({ options: o }) };
  const editing = query.get("event"); // stays in the address, so a refresh opens the same event
  const link = (to: P.Step, at = "") => `/events/build?${new URLSearchParams({ ...(editing && { event: editing }), ...(to !== "page" && { step: to }), ...(at && { tab: at }) })}`.replace(/\?$/, "");
  const show = (to: P.Step, at = "") => { window.history.pushState(null, "", link(to, at)); window.scrollTo(0, 0); };
  const closePreview = () => { setPreview(false); if (query.has("preview")) window.history.replaceState(null, "", link(step)); };
  const toTab = (at: string) => window.history.pushState(null, "", link(step, at)); // tabs on the page itself keep the scroll position
  const go = async (to: P.Step, at?: string) => { if (other === null) keep(d); else if (!(await replace())) return; show(to, at); };
  /** Opens a step at the part that needs work. On the tickets step, `at` is a tab. */
  const fix = (to: P.Step, at?: string) => { if (to === "tax") { window.location.assign("/settings?tab=payments"); return; } if (to === "page") part.current = at ?? ""; go(to, to === "page" ? undefined : at); };
  useEffect(() => { if (step === "page" && part.current) { document.getElementById(part.current)?.scrollIntoView(); part.current = ""; } }, [step]);
  const clear = () => { localStorage.removeItem(KEY); setD(newDraft(loadSettings())); setSaved(""); window.history.pushState(null, "", "/events/build"); window.scrollTo(0, 0); };
  const dates = repeats(d) ? d.dates.length : 1;
  const start = lastStart(d); // ticket sales run until then
  const state = P.stateOf(d.pub, now);
  const hasTickets = d.setup.tickets.length > 0;
  const away = !!d.pub.site && (step === "dashboard" || step === "guests" || step === "reports" || (step === "offline" && tab === "bookings"));

  if (opening) return <p className={styles.note} role="status">Opening the event…</p>;
  return (
    <div className={styles.wrap}>
      <aside className={`${styles.rail} no-print`}>
        <Link href="/" className={styles.back}>← All events</Link>
        <div className={styles.summary}>
          <h2>{d.title.trim() || "Untitled event"}</h2>
          <p>{whenText(d, now)}</p>
          <p><span className={styles.flag}>{state === "draft" ? "Draft" : state === "scheduled" ? "Scheduled" : !d.pub.site ? "Trial" : d.pub.sent !== markOf(d) ? "Changes not sent" : "Published"}</span></p>
        </div>
        <EventMenu live={state !== "draft"} site={d.pub.site} tickets={hasTickets} step={step} tab={tab} onGo={go} onPreview={() => setPreview(true)}>
        <ol className={styles.steps} aria-label="Steps">
          <li><button type="button" className={styles.step} aria-current={step === "page" ? "step" : undefined} data-done={ready ? "" : undefined} onClick={() => go("page")}><span className={styles.dot}>{ready ? "✓" : 1}</span><span>Build event page<small>Add the details people need to decide</small></span></button>
            {step === "page" && <ul className={styles.parts}>{partsOf(d, missing).map((x) => <li key={x.id}><a href={`#${x.id}`} data-done={x.done ? "" : undefined}>{x.label}{x.done && <span aria-label="done">✓</span>}</a></li>)}</ul>}</li>
          <li><button type="button" className={styles.step} aria-current={step === "tickets" && !tab ? "step" : undefined} data-done={hasTickets ? "" : undefined} disabled={!ready && !hasTickets} onClick={() => go("tickets")}><span className={styles.dot}>{hasTickets ? "✓" : 2}</span><span>Add tickets<small>{hasTickets ? `${d.setup.tickets.length} ${d.setup.tickets.length === 1 ? "type" : "types"}, ${T.capacity(d.setup)} people${dates > 1 ? " a date" : ""}` : "Prices, quantities and discounts"}</small></span></button></li>
          <li><button type="button" className={styles.step} aria-current={step === "publish" && !tab ? "step" : undefined} data-done={state !== "draft" ? "" : undefined} disabled={!hasTickets} onClick={() => go("publish")}><span className={styles.dot}>{state !== "draft" ? "✓" : 3}</span><span>Publish<small>Review it, then let people book</small></span></button></li>
        </ol>
        </EventMenu>
      </aside>

      {preview && <Preview d={d} start={start} onClose={closePreview} />}

      {away ? (
        <div className={styles.main}>
          <h1 className="display-3">Real bookings</h1>
          <section className={tix.blank}><h2>This event is in the booking system</h2><p>Its sales, bookings and guests are on its own page.</p><Link className="btn solid sm" href={`/events/${d.pub.site}`}>Open event</Link></section>
        </div>
      )
      : step === "tickets" ? <TicketsStep s={d.setup} dates={dates} start={start} live={state !== "draft"} sold={d.pub.site ? null : busiest(d, now)} missing={P.blockers(d, now).filter((x) => x.step === "tickets").map((x) => x.text)} tab={tab} onTab={toTab} onChange={saveSetup} onNext={() => go("publish")} onPreview={() => setPreview(true)} tax={d.options.tax} />
      : step === "dashboard" ? <EventDashboard d={d} onChange={(pub) => change({ pub })} onGo={go} />
      : step === "guests" ? <GuestPages d={d} tab={tab} onChange={change} onGo={go} />
      : step === "reports" ? <Reports d={d} tab={tab} onChange={change} onGo={go} />
      : step === "payments" ? <Payments d={d} onGo={go} />
      : step === "offline" && tab === "bookings" ? <OfflineBookings {...options} onGo={go} />
      : step === "offline" ? <OfflinePayments {...options} onGo={go} />
      : step === "form" ? <OrderForm {...options} tab={tab} onTab={toTab} />
      : step === "confirmation" ? <Confirmation {...options} />
      : step === "changes" ? <Changes {...options} />
      : step === "waitlist" ? <Waitlist {...options} tab={tab} onTab={toTab} onSetup={(setup, o) => change({ setup, options: o })} />
      : step === "publish" ? <PublishStep d={d} tab={tab} onChange={(pub) => change({ pub })} onFix={fix} onPreview={() => setPreview(true)} onClear={clear} />
      : <PageStep d={d} missing={missing} saved={saved} other={other} onChange={change} onReplace={replace} onPreview={() => setPreview(true)} onNext={() => go("tickets")} />}
    </div>
  );
}

const fmtDate = (iso: string) => (iso ? new Date(iso + "T12:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }) : "");
const fmtTime = (t: string) => { const [h, m] = t.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

/** How the event page will look to guests, on a desktop or a phone. Built from what is typed so far. */
function Preview({ d, start, onClose }: { d: Draft; start: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [phone, setPhone] = useState(false);
  const [now] = useState(T.indiaNow);
  const [settings] = useStored(loadSettings, saveSettings);
  const by = settings && profileOf(settings, d.pub.organizer);
  const links = by ? [by.website.replace(/^https?:\/\//, ""), by.instagram && `@${by.instagram}`, by.email].filter(Boolean) : [];
  const shown = d.setup.tickets.filter((t) => !t.hidden);
  const off = d.options.offline;
  const offline = shown.some((t) => t.kind === "paid" && (off.all || off.to.includes(t.id))) ? waysOn(off) : [];
  useEffect(() => { ref.current?.showModal(); }, []);
  const hours = start && `${fmtTime(startOf(d, now).slice(11))}${d.endTime ? ` to ${fmtTime(d.endTime)}` : ""}`;
  const dates = repeats(d) ? comingDates(d, now) : [];
  const where = d.where === "venue" ? d.place : d.where === "online" ? "Online" : "To be announced";
  const missing = [!d.cover && "a cover photo", !d.title.trim() && "a title", !start && "a date", !d.overview.trim() && "an overview", !shown.length && "a ticket guests can see"].filter(Boolean);
  return (
    <dialog ref={ref} className={styles.dialog} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }} aria-label="Event page preview">
      <div className={styles.pbar}>
        <strong>Preview</strong>
        <div className={styles.tabs} style={{ marginTop: 0 }} role="group" aria-label="Screen size">
          <button type="button" className={styles.tab} aria-pressed={!phone} onClick={() => setPhone(false)}>Desktop</button>
          <button type="button" className={styles.tab} aria-pressed={phone} onClick={() => setPhone(true)}>Phone</button>
        </div>
        <button type="button" className="btn solid sm" onClick={() => ref.current?.close()}>Close preview</button>
      </div>
      {missing.length > 0 && <p className={styles.pnote}>Still missing: {missing.join(", ")}.</p>}
      <article className={styles.pframe} data-phone={phone ? "" : undefined}>
        <div className={styles.pcover} style={d.cover ? { backgroundImage: `url(${d.cover})` } : undefined}>{!d.cover && <span>Cover photo</span>}</div>
        <div className={styles.pbody}>
          <h2>{d.title.trim() || "Event title"}</h2>
          <p className={styles.plede}>{d.summary.trim() || "A short, clear sentence about your event."}</p>
          <dl className={styles.pfacts}>
            <div><dt>When</dt><dd>{!start ? "Date not set" : repeats(d) ? `${datesOf(d).length === 1 ? fmtDate(d.dates[0]) : `${dayName(d.dates[0], { day: "numeric", month: "short" })} to ${dayName(d.dates.at(-1)!, { day: "numeric", month: "short", year: "numeric" })}, on ${d.dates.length} dates`} · ${hours}` : d.type === "days" && d.endDate ? `${fmtDate(d.startDate)}, ${fmtTime(d.startTime)} to ${fmtDate(d.endDate)}${d.endTime && `, ${fmtTime(d.endTime)}`}` : `${fmtDate(d.startDate)} · ${hours}`}</dd></div>
            <div><dt>Where</dt><dd>{where || "Place not set"}</dd></div>
            {d.age && <div><dt>Age</dt><dd>{d.age}</dd></div>}
            {d.door && <div><dt>Doors</dt><dd>{d.door} minutes before start</dd></div>}
            {d.parking && <div><dt>Parking</dt><dd>{d.parking}</dd></div>}
          </dl>
          {d.overview.trim() && <><h3>About this event</h3><p style={{ whiteSpace: "pre-line" }}>{d.overview}</p></>}
          {d.lineup.length > 0 && <><h3>Lineup</h3><p>{d.lineup.join(" · ")}</p></>}
          {d.agenda.length > 0 && <><h3>Agenda</h3><ul className={styles.plist}>{d.agenda.map((a, i) => <li key={i}><b>{fmtTime(a.time)}</b> {a.title}</li>)}</ul></>}
          {d.faqs.length > 0 && <><h3>Questions</h3>{d.faqs.map((f, i) => <p key={i}><b>{f.q}</b><br />{f.a}</p>)}</>}
          {dates.length > 0 && <><h3>Choose a date</h3><ul className={styles.pdates}>{dates.slice(0, 8).map((x, i) => <li key={x} data-on={i ? undefined : ""}>{dayName(x, { weekday: "short" })}<b>{dayName(x, { day: "numeric" })}</b>{dayName(x, { month: "short" })}</li>)}</ul>{dates.length > 8 && <p>And {dates.length - 8} more {dates.length === 9 ? "date" : "dates"}</p>}</>}
          {shown.length > 0 && <><h3>Tickets</h3><ul className={tix.ptickets}>{shown.map((t) => {
            const price = T.shownPrice(t, d.setup, start, now);
            const tax = withTax(d.options.tax, t, price);
            return <li key={t.id}><span>{t.name}{tax.gst > 0 && <small>{d.options.tax.mode === "add" ? `plus ${T.rupees(tax.gst)} GST` : "GST included"}</small>}{t.description && <small>{t.description}</small>}{d.setup.showLeft && <small>{Number(t.quantity) - T.heldOf(d.setup, t.id)} left</small>}</span><span>{t.kind === "paid" && price < Number(t.price) ? <><s>{T.priceLabel(t)}</s> {T.rupees(price)}</> : T.priceLabel(t)}</span></li>;
          })}</ul>{offline.length > 0 && <p>You can also pay offline: {offline.map((w) => w.label.toLowerCase().replace("upi", "UPI")).join(", ")}.</p>}</>}
          <span className="btn solid sm" aria-disabled="true">{d.setup.button}</span>
          {d.pub.organizer.trim() && <><h3>Organized by</h3><div className={set.by}><Logo p={by ?? { name: d.pub.organizer, logo: "" }} /><div>
            <strong>{d.pub.organizer}</strong>
            {by?.bio && <p style={{ whiteSpace: "pre-line" }}>{by.bio}</p>}
            {links.length > 0 && <p>{links.join(" · ")}</p>}
          </div></div></>}
        </div>
      </article>
    </dialog>
  );
}
