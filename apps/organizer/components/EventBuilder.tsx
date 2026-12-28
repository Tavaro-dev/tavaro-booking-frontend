"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useReady } from "@tavaro/ui/ready";
import { useAutosave } from "./useAutosave";
import { useSettings } from "./TeamSettings";
import ui from "./ui.module.css";
import styles from "./builder.module.css";
import { EventDashboard } from "./EventDashboard";
import { GuestPages } from "./GuestPages";
import { OrderForm } from "./OrderForm";
import { PageStep, partOf, partsOf, reveal } from "./PageStep";
import { Changes, Confirmation, Waitlist } from "./OrderOptions";
import { OfflinePayments } from "./MoneyOptions";
import { OfflineBookings } from "./OfflineBookings";
import { Payments } from "./Payments";
import { PublishStep, publishPartOf, publishPartsOf } from "./PublishStep";
import { Reports } from "./Reports";
import { TicketsStep } from "./TicketsStep";
import { EventMenu } from "./EventMenu";
import { EventPreview } from "./EventPreview";
import type { Draft } from "@/lib/draft";
import { lastStart, repeats, whenText } from "@/lib/dates";
import { openDraftAction } from "@/app/actions";
import { newDraft } from "@/lib/settings";
import { busiest } from "@/lib/guests";
import type { Options } from "@/lib/options";
import type { EventAdmin, EventSummary } from "@tavaro/core/organizer";
import { TEMPLATES } from "@/lib/templates";
import { fromSite, markOf, sameOnSite } from "@/lib/connect";
import { photoFrom } from "@/lib/image";
import * as P from "@/lib/publish";
import { sameTax } from "@/lib/tax";
import * as T from "@/lib/tickets";

/** `statuses`: every event in the booking system, so a draft published before opens as it is there now. `event`: the one to edit. `draft`: the unfinished one to carry on with. */
export function EventBuilder({ template, event, draft, statuses }: { template?: string; event?: EventAdmin; draft?: string; statuses: Record<string, EventSummary["status"]> }) {
  const settings = useSettings();
  const usable = useReady();
  const [d, setD] = useState<Draft>(() => newDraft(settings, template ? TEMPLATES[template] : {}));
  const [first] = useState(statuses); // publishing refreshes the page, and that must not read an older draft back in
  const [source] = useState(event); // the same goes for the event itself
  const [wanted] = useState(draft); // and once a new one is saved its id is in the address
  const [opening, setOpening] = useState<"" | "yes" | "failed" | "gone">(event || draft ? "yes" : ""); // nothing can be typed before it is here, or an empty event would be saved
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

  const { state: saving, why, save, flush, keepMine, opened } = useAutosave((id) => {
    const to = new URLSearchParams(window.location.search);
    to.delete("template"); // a refresh opens what was saved, not the template again
    if (!to.has("event")) to.set("draft", id);
    window.history.replaceState(null, "", `/events/build?${to}`);
  });

  useEffect(() => {
    if (!source && !wanted) return;
    let gone = false;
    const open = async () => {
      const [found, cover] = await Promise.all([openDraftAction(source ? { event: source.id } : { id: wanted! }), source ? photoFrom(source.imageId) : ""]);
      if (gone) return;
      const kept = found?.draft;
      if (!source && kept?.pub.site) return window.location.replace(`/events/build?event=${encodeURIComponent(kept.pub.site)}`); // published since
      if (!source && !kept) return setOpening("gone");
      if (kept?.pub.site && first[kept.pub.site] !== "published") kept.pub.liveAt = ""; // taken off sale or cancelled on its own page
      if (kept?.pub.site && !kept.pub.liveAt && first[kept.pub.site] === "published") kept.pub.liveAt = T.indiaNow();
      if (found) opened({ id: found.id, version: found.version, cover: found.draft.cover });
      const there = source && fromSite(source, settings, cover, T.indiaNow());
      const unsent = !!kept && (!kept.pub.liveAt || kept.pub.sent !== markOf(kept) || kept.setup.holds.length > 0);
      if (kept && there && sameOnSite(kept, there)) kept.pub.version = there.pub.version; // nobody changed what guests get
      const x = there && !(kept && (unsent || sameOnSite(kept, there))) ? there : kept!; // what was saved has more than the booking system keeps, or work not sent yet
      latest.current = x;
      setD(x);
      setOpening("");
    };
    open().catch((e) => { console.error(e); if (!gone) setOpening("failed"); });
    return () => { gone = true; };
  }, [first, source, wanted]); // eslint-disable-line react-hooks/exhaustive-deps -- opened once, with the settings of that moment

  const missing = P.blockers(d, now).filter((x) => x.step === "page");
  const ready = missing.every((x) => x.at === "cover");
  /** Works on the newest draft, because a photo can finish loading after more was typed. */
  const change = (part: Partial<Draft>) => { const was = latest.current.pub.site; const x = { ...latest.current, ...part }; latest.current = x; setD(x); setNow(T.indiaNow()); save(x, part.pub?.site !== undefined && part.pub.site !== was); };
  // Turning on one ticket's waitlist replaces the list for the whole event.
  const saveSetup = (setup: T.Setup) => {
    const { waitlist: w, tax, offline } = d.options;
    const kept = (ids: string[]) => ids.filter((x) => setup.tickets.some((t) => t.id === x)); // a deleted ticket must not count as chosen
    change({ setup, options: { ...d.options, tax: { ...tax, to: kept(tax.to) }, offline: { ...offline, to: kept(offline.to) }, waitlist: w.event && setup.tickets.some((t) => t.waitlist) ? { ...w, event: false } : w } });
  };
  const options = { d, onChange: (o: Options) => change({ options: o }) };
  const editing = (["event", "draft"] as const).flatMap((k) => { const v = query.get(k); return v ? [[k, v]] : []; }); // stays in the address, so a refresh opens the same event
  const link = (to: P.Step, at = "") => `/events/build?${new URLSearchParams({ ...Object.fromEntries(editing), ...(to !== "page" && { step: to }), ...(at && { tab: at }) })}`.replace(/\?$/, "");
  const show = (to: P.Step, at = "") => { window.history.pushState(null, "", link(to, at)); window.scrollTo(0, 0); };
  const closePreview = () => { setPreview(false); if (query.has("preview")) window.history.replaceState(null, "", link(step)); };
  const toTab = (at: string) => window.history.pushState(null, "", link(step, at)); // tabs on the page itself keep the scroll position
  const go = (to: P.Step, at?: string) => show(to, at);
  /** Opens a step at the part that needs work. On the tickets step, `at` is a tab. */
  const fix = async (to: P.Step, at?: string) => { if (to === "tax") { await flush(); window.location.assign("/settings?tab=payments"); return; } if (to === "page") part.current = at ?? ""; go(to, to === "page" ? partOf(at) : to === "publish" ? publishPartOf(at) : at); };
  useEffect(() => { if (step === "page" && part.current) { reveal(part.current); part.current = ""; } }, [step, tab]);
  const startNew = async () => { await flush(); window.location.assign("/events/build?template=blank"); };
  const dates = repeats(d) ? d.dates.length : 1;
  const start = lastStart(d); // ticket sales run until then
  const state = P.stateOf(d.pub, now);
  const hasTickets = d.setup.tickets.length > 0;
  const away = !!d.pub.site && (step === "dashboard" || step === "guests" || step === "reports" || (step === "offline" && tab === "bookings"));

  // An event from the booking system keeps its own GST. This is the way to bring it in line with Settings.
  const ownTax = !!d.pub.kept && (step === "tickets" || step === "publish") && P.takesMoney(d) && !sameTax(d.options.tax, settings.tax);

  if (opening === "yes") return <p className={ui.note} role="status">Opening the event…</p>;
  if (opening) return (
    <section className={ui.blank} role="alert">
      <h1 className="display-3">{opening === "gone" ? "This event was deleted" : "We couldn't open the event"}</h1>
      <p>{opening === "gone" ? "Someone in your team deleted it." : "Nothing is lost. Check your connection and try again."}</p>
      {opening === "gone" ? <Link className="btn solid sm" href="/">See all events</Link> : <button type="button" className="btn solid sm" onClick={() => window.location.reload()}>Try again</button>}
    </section>
  );
  const parts = (list: { id: string; label: string; done: boolean }[]) => <ul className={styles.parts}>{list.map((x) => <li key={x.id}><button type="button" aria-current={tab === x.id ? "page" : undefined} onClick={() => go(step, x.id)}>{x.label}{x.done && <span aria-label="done">✓</span>}</button></li>)}</ul>;
  const publishFrom = () => go("publish", state === "draft" ? "find" : ""); // once it is out, what matters is what guests have now
  return (
    <div className={styles.wrap} inert={!usable /* what is typed before then would show, but never be saved */}>
      <aside className={`${styles.rail} no-print`}>
        <Link href="/" className={ui.back}>← All events</Link>
        <div className={styles.summary}>
          <h2>{d.title.trim() || "Untitled event"}</h2>
          <p>{whenText(d, now)}</p>
          <div><span className={styles.flag}>{state === "draft" ? "Draft" : state === "scheduled" ? "Scheduled" : !d.pub.site ? "Trial" : d.pub.sent !== markOf(d) ? "Changes not sent" : "Published"}</span><p role="status">{saving === "" ? "Saves as you type" : saving === "yes" ? "Changes are saved" : saving === "busy" ? "Saving…" : "Not saved"}</p></div>
        </div>
        <EventMenu live={state !== "draft"} site={d.pub.site} tickets={hasTickets} step={step} tab={tab} onGo={go} onPreview={() => setPreview(true)}>
        <ol className={styles.steps} aria-label="Steps">
          <li><button type="button" className={styles.step} aria-current={step === "page" ? "step" : undefined} data-done={ready ? "" : undefined} onClick={() => go("page")}><span className={styles.dot}>{ready ? "✓" : 1}</span>Event page</button>
            {step === "page" && parts(partsOf(d, missing))}</li>
          <li><button type="button" className={styles.step} aria-current={step === "tickets" && !tab ? "step" : undefined} data-done={hasTickets ? "" : undefined} disabled={!ready && !hasTickets} onClick={() => go("tickets")}><span className={styles.dot}>{hasTickets ? "✓" : 2}</span><span>Tickets{hasTickets && <small>{`${d.setup.tickets.length} ${d.setup.tickets.length === 1 ? "type" : "types"}, ${T.capacity(d.setup)} people${dates > 1 ? " a date" : ""}`}</small>}</span></button></li>
          <li><button type="button" className={styles.step} aria-current={step === "publish" ? "step" : undefined} data-done={state !== "draft" ? "" : undefined} disabled={!hasTickets} onClick={publishFrom}><span className={styles.dot}>{state !== "draft" ? "✓" : 3}</span>Publish</button>
            {step === "publish" && parts(publishPartsOf(P.blockers(d, now)))}</li>
        </ol>
        </EventMenu>
      </aside>

      {(saving === "failed" || saving === "conflict") && (
        <section className={`${styles.unsaved} no-print`} role="alert">
          <p><strong>{saving === "failed" ? "Your last changes aren't saved" : "Someone else changed this event"}</strong>{saving === "failed" ? `${why} We keep trying, so leave this page open.` : "They saved it while you had it open. Open theirs and lose your last changes, or keep yours and replace theirs."}{saving === "conflict" && why.startsWith("We") && ` ${why}`}</p>
          {saving === "conflict" && <div><button type="button" className="btn solid sm" onClick={() => window.location.reload()}>Open theirs</button><button type="button" className={ui.link} onClick={keepMine}>Keep mine</button></div>}
        </section>
      )}
      {ownTax && (
        <section className={`${styles.unsaved} no-print`}>
          <p><strong>This event has its own GST</strong>{d.options.tax.on ? `It charges ${d.options.tax.rate}%.` : "It doesn't charge GST."} {settings.tax.on ? `Your settings say ${settings.tax.rate}%.` : "Your settings say you don't charge it."}</p>
          <div><button type="button" className="btn outline sm" onClick={() => change({ options: { ...d.options, tax: { ...d.options.tax, ...settings.tax } } })}>Use my settings</button></div>
        </section>
      )}

      {preview && <EventPreview d={d} start={start} onClose={closePreview} />}

      {away ? (
        <div className={ui.main}>
          <h1 className="display-3">Real bookings</h1>
          <section className={ui.blank}><h2>This event is in the booking system</h2><p>Its sales, bookings and guests are on its own page.</p><Link className="btn solid sm" href={`/events/${d.pub.site}`}>Open event</Link></section>
        </div>
      )
      : step === "tickets" ? <TicketsStep s={d.setup} dates={dates} start={start} live={state !== "draft"} sold={d.pub.site ? null : busiest(d, now)} missing={P.blockers(d, now).filter((x) => x.step === "tickets").map((x) => x.text)} tab={tab} onTab={toTab} onChange={saveSetup} onNext={publishFrom} onPreview={() => setPreview(true)} tax={d.options.tax} />
      : step === "dashboard" ? <EventDashboard d={d} onChange={(pub) => change({ pub })} onGo={go} />
      : step === "guests" ? <GuestPages d={d} tab={tab} onChange={change} onGo={go} />
      : step === "reports" ? <Reports d={d} tab={tab} onChange={change} onGo={go} />
      : step === "payments" ? <Payments d={d} onGo={go} />
      : step === "offline" && tab === "bookings" ? <OfflineBookings {...options} onGo={go} />
      : step === "offline" ? <OfflinePayments {...options} onGo={go} />
      : step === "form" ? <OrderForm {...options} tab={tab} onTab={toTab} />
      : step === "confirmation" ? <Confirmation {...options} />
      : step === "changes" ? <Changes {...options} />
      : step === "waitlist" ? <Waitlist {...options} onSetup={(setup, o) => change({ setup, options: o })} />
      : step === "publish" ? <PublishStep d={d} tab={tab} onPart={(at) => go("publish", at)} onChange={(pub) => change({ pub })} onSave={flush} onFix={fix} onPreview={() => setPreview(true)} onNew={startNew} />
      : <PageStep d={d} part={tab} missing={missing} onPart={(at) => go("page", at)} onFix={(at) => fix("page", at)} onChange={change} onPreview={() => setPreview(true)} onNext={() => go("tickets")} />}
    </div>
  );
}
