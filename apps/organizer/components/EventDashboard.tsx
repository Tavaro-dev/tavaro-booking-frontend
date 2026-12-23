"use client";

import { useState } from "react";
import admin from "@tavaro/ui/admin.module.css";
import { eventMoney } from "@/lib/finance";
import { toGo } from "@/lib/home";
import { waitMode } from "@/lib/options";
import * as G from "@/lib/guests";
import * as P from "@/lib/publish";
import * as S from "@/lib/sales";
import { allPlaces, datesOf, endOf, lastStart, whenText } from "@/lib/dates";
import * as T from "@/lib/tickets";
import type { Draft } from "./EventBuilder";
import { NotConnected } from "./Payments";
import { Room } from "./Room";
import { Field, Switch } from "./TicketsStep";
import b from "./builder.module.css";
import ev from "./event.module.css";
import tix from "./tickets.module.css";
import styles from "./dashboard.module.css";

const BASE = "tavaro.in/experiences/";
const inr = (n: number) => T.rupees(n);
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short" });

export function EventDashboard({ d, admin: isAdmin, onChange, onGo }: { d: Draft; admin: boolean; onChange: (p: P.Publishing) => void; onGo: (step: P.Step, tab?: string) => void }) {
  const p = d.pub;
  const [now] = useState(T.indiaNow);
  const [said, setSaid] = useState("");
  const state = P.stateOf(p, now);
  const start = P.startOf(d, now);
  const dates = Math.max(1, datesOf(d).length); // each has the full number of places

  if (state === "draft") {
    return <div className={b.main}><h1 className="display-3">Event dashboard</h1><section className={tix.blank}><h2>Publish the event first</h2><p>Sales, bookings and attendees show up here once it is published.</p><button type="button" className="btn solid sm" onClick={() => onGo("publish")}>Go to publish</button></section></div>;
  }

  const orders = p.sample ? S.sampleOrders(d, now, p.refunded) : [];
  const rows = G.bookings(d, now);
  const sum = G.totals(d, now);
  const capacity = allPlaces(d);
  const people = (list: G.Row[]) => list.reduce((n, x) => n + G.peopleOf(x), 0);
  const week = S.dayBefore(now.slice(0, 10), 6);
  const fresh = people(rows.filter((x) => G.ticketed(x) && x.at >= week));
  const held = d.setup.holds.reduce((n, h) => n + Number(h.count) * Number(d.setup.tickets.find((t) => t.id === h.ticket)?.admits ?? 1), 0) * dates;
  const aside = held + people(rows.filter((x) => G.holds(x) && !G.ticketed(x)));
  const views = orders.length * 23; // sample only, until page views are counted
  const name = d.title.trim();
  const over = !!start && now > endOf(d);
  const [big, rest] = toGo(start, now);
  const heading = over ? "Your event is over" : dates > 1 && start > now ? `${big} ${big === "Today" ? "is your next date" : `${rest.replace("to go", "to your next date")}`}` : big === "Now" ? "Your event is on now" : `${big} ${rest}`;

  return (
    <div className={b.main}>
      <div className={b.topbar}>
        <div>
          <h1 className="display-3">{start ? heading : "Event dashboard"}</h1>
          {dates > 1 && !over && <p className={b.note}>{whenText(d, now)}. The numbers below add up every date.</p>}
          {state === "scheduled" && <p className={b.note}>The event goes live {T.showTime(p.liveAt)}</p>}
        </div>
        <Share url={`https://${BASE}${p.slug || S.slug(name) || "event"}`} title={name} onSaid={setSaid} />
      </div>
      <p className={tix.said} role="status" data-on={said ? "" : undefined}>{said}</p>

      <section className={ev.house} aria-label="Bookings at a glance">
        <Room capacity={capacity} people={sum.people} fresh={fresh} aside={aside} />
        <div className={ev.types}>
          <header><h2>Tickets sold</h2><button type="button" className={tix.link} onClick={() => onGo("tickets")}>Edit tickets</button></header>
          <ul>{d.setup.tickets.map((t) => {
            const sold = sum.sold[t.id] ?? 0;
            const total = (Number(t.quantity) - T.heldOf(d.setup, t.id)) * dates;
            const price = t.kind === "paid" ? T.shownPrice(t, d.setup, lastStart(d), now) : 0;
            const sale = T.saleState(t, lastStart(d), now);
            const note = total > 0 && sold >= total ? "Sold out" : t.hidden ? "Hidden from guests" : state === "scheduled" ? "Not on sale yet" : sale === "later" ? `On sale from ${T.showTime(t.from)}` : sale === "ended" ? "Sales ended" : "On sale";
            return (
              <li key={t.id}>
                <h3>{t.name}</h3><p>{t.kind === "paid" && price < Number(t.price) ? <><s>{T.priceLabel(t)}</s> {inr(price)}</> : T.priceLabel(t)}</p>
                <span className={ev.bar}><i style={{ width: `${total > 0 ? Math.min(100, (sold / total) * 100) : 0}%` }} /></span>
                <p>{sold.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")} sold</p><p>{note}</p>
              </li>
            );
          })}</ul>
        </div>
        <dl className={ev.sums}>
          <div><dt>Ticket sales</dt><dd>{inr(sum.sales)}</dd><dd>{[sum.refunds > 0 && `${inr(sum.refunds)} refunded`, sum.direct > 0 && `${inr(sum.direct)} more paid to you directly`].filter(Boolean).join(", ") || "Before Razorpay fees"}</dd></div>
          <div><dt>On its way to your bank</dt><dd>{inr(eventMoney(d, now).coming)}</dd><dd><button type="button" className={tix.link} onClick={() => onGo("payments")}>See your payouts</button></dd></div>
          <div><dt>Page views</dt><dd>{views.toLocaleString("en-IN")}</dd><dd>{(orders.length * 3).toLocaleString("en-IN")} people saved the event</dd></div>
        </dl>
      </section>
      <div className={ev.sample}><Switch label={p.sample ? "These are sample sales, not real bookings" : "Sample sales are off. Real bookings show here once the booking system is connected."} on={p.sample} set={(sample) => onChange({ ...p, sample })} /></div>
      {P.takesMoney(d) && <NotConnected admin={isAdmin} />}

      <Trend orders={orders} now={now} />

      <div className={ev.pair}>
        <Next d={d} sum={sum} unpaid={rows.filter((x) => x.status === "unpaid" || x.status === "late").length} now={now} onGo={onGo} />
        <section>
          <header><h2>Latest bookings</h2>{rows.length > 0 && <button type="button" className={tix.link} onClick={() => onGo("guests", "bookings")}>See all</button>}</header>
          {rows.length ? <ul>{rows.slice(0, 5).map((x) => (
            <li key={x.code} data-off={G.holds(x) ? undefined : ""}>
              <div><strong>{x.name}</strong><p>{x.lines.map((l) => `${l.count} ${l.name}`).join(", ")}</p></div>
              <div><strong>{x.total ? inr(x.total) : "Free"}</strong><p>{x.status === "paid" || x.status === "free" ? T.showTime(x.at) : G.STATUS[x.status]}</p></div>
            </li>
          ))}</ul> : <p className={b.note}>No one has booked yet. Copy the event link and send it to people you know.</p>}
        </section>
      </div>

      <EventLink slug={p.slug || S.slug(name) || "event"} onSave={(slug) => { onChange({ ...p, slug }); setSaid("Event link changed."); }} />
    </div>
  );
}

function Share({ url, title, onSaid }: { url: string; title: string; onSaid: (t: string) => void }) {
  const copy = async () => { try { await navigator.clipboard.writeText(url); onSaid("Link copied. It opens once the booking system is connected."); } catch { onSaid(`Couldn't copy. The link is ${url}`); } };
  const share = async () => {
    if (!navigator.share) return copy();
    try { await navigator.share({ title, url }); } catch (e) { if ((e as Error).name !== "AbortError") await copy(); } // closing the share sheet is not an error
  };
  return <div><button type="button" className="btn outline sm" onClick={copy}>Copy event link</button><button type="button" className="btn solid sm" onClick={share}>Share</button></div>;
}

function EventLink({ slug, onSave }: { slug: string; onSave: (s: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  if (typed !== null) {
    const next = S.slug(typed);
    return (
      <form className={styles.link} onSubmit={(e) => { e.preventDefault(); if (next) { onSave(next); setTyped(null); } }}>
        <div className={styles.grow}><Field label="End of the link" value={typed} max={60} set={setTyped} hint={next ? `${BASE}${next}` : "Use at least one letter or number."} /></div>
        <button type="button" className="btn outline sm" onClick={() => setTyped(null)}>Cancel</button>
        <button type="submit" className="btn solid sm" disabled={!next}>Save link</button>
      </form>
    );
  }
  return (
    <div className={styles.link}>
      <p className={styles.grow}><small>Event link</small>{BASE}<strong>{slug}</strong></p>
      <button type="button" className={tix.link} onClick={() => setTyped(slug)}>Edit link</button>
    </div>
  );
}

export const when = (x: { from: string; to: string }) => (x.from === x.to ? day(x.from) : `${day(x.from)} to ${day(x.to)}`);

/* One measure at a time, so one colour and one axis. */
export function Columns({ bars, show, unit, label }: { bars: { from: string; to: string; n: number }[]; show: (n: number) => string; unit?: [one: string, many: string]; label: string }) {
  const [at, setAt] = useState<number | null>(null);
  const steps = S.ticks(Math.max(...bars.map((x) => x.n)));
  const top = steps.at(-1)!;
  const on = at === null ? undefined : bars[at];
  return (
    <div className={styles.chart} role="img" aria-label={label}>
      <div className={styles.axis}>{steps.map((n) => <span key={n} style={{ bottom: `${(n / top) * 100}%` }}>{show(n)}</span>)}</div>
      <div className={styles.plot} onPointerLeave={() => setAt(null)}>
        {steps.map((n) => <hr key={n} style={{ bottom: `${(n / top) * 100}%` }} />)}
        {bars.map((x, i) => <span key={x.from} className={styles.slot} data-on={at === i ? "" : undefined} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}><i style={{ height: `${(x.n / top) * 100}%` }} /></span>)}
        {on && at !== null && <div className={styles.tip} style={{ left: `clamp(70px, ${((at + 0.5) / bars.length) * 100}%, calc(100% - 70px))` }}><strong>{show(on.n)}{unit && ` ${unit[on.n === 1 ? 0 : 1]}`}</strong>{when(on)}</div>}
      </div>
      <div className={styles.dates}>{[...new Set([0, Math.floor(bars.length / 2), bars.length - 1])].map((i) => <span key={i}>{day(i === bars.length - 1 ? bars[i].to : bars[i].from)}</span>)}</div>
    </div>
  );
}

function Trend({ orders, now }: { orders: S.Order[]; now: string }) {
  const [days, setDays] = useState("30");
  const [what, setWhat] = useState<"sales" | "tickets">("sales");
  const bars = S.trend(orders, now, Number(days));
  const show = (n: number) => (what === "sales" ? inr(n) : n.toLocaleString("en-IN"));
  const total = bars.reduce((n, x) => n + x[what], 0);
  return (
    <section className={ev.trend}>
      <header className={styles.charthead}>
        <div><h2>Online sales</h2><p className={b.note}>{total ? `${show(total)} ${what === "sales" ? "in sales" : "tickets"} in this time` : "No sales in this time"}</p></div>
        <div className={styles.filters}>
          <label><span className={styles.sr}>Show</span><select value={what} onChange={(e) => setWhat(e.target.value as "sales" | "tickets")}><option value="sales">Rupees</option><option value="tickets">Tickets</option></select></label>
          <label><span className={styles.sr}>Time</span><select value={days} onChange={(e) => setDays(e.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="91">Last 13 weeks</option></select></label>
        </div>
      </header>
      <Columns key={days} bars={bars.map((x) => ({ from: x.from, to: x.to, n: x[what] }))} show={show} unit={what === "tickets" ? ["ticket", "tickets"] : undefined} label={`${what === "sales" ? "Sales in rupees" : "Tickets sold"}, ${total ? show(total) : "none"} in total. The table below has every number.`} />
      <details className={styles.table}><summary>Show as a table</summary>
        <table className={admin.table}><thead><tr><th>When</th><th className={admin.num}>Tickets</th><th className={admin.num}>Sales</th></tr></thead><tbody>{[...bars].reverse().map((x) => <tr key={x.from}><td>{when(x)}</td><td className={admin.num}>{x.tickets}</td><td className={admin.num}>{inr(x.sales)}</td></tr>)}</tbody></table>
      </details>
    </section>
  );
}

/** Suggestions from how this event is set up and selling, most urgent first. */
function Next({ d, sum, unpaid, now, onGo }: { d: Draft; sum: ReturnType<typeof S.sums>; unpaid: number; now: string; onGo: (step: P.Step, tab?: string) => void }) {
  const s = d.setup;
  const tips: { title: string; text: string; button: string; step: P.Step; tab?: string }[] = [];
  if (unpaid) tips.push({ title: `${unpaid} offline ${unpaid === 1 ? "booking is" : "bookings are"} unpaid`, text: "Mark them as paid when the money reaches you.", button: "See offline bookings", step: "offline", tab: "bookings" });
  const most = G.busiest(d, now);
  const low = s.tickets.find((t) => { const left = Number(t.quantity) - T.heldOf(s, t.id) - (most[t.id] ?? 0); return !t.hidden && (most[t.id] ?? 0) > 0 && left <= Number(t.quantity) * 0.2; });
  if (low) tips.push({ title: `${low.name} is nearly gone${datesOf(d).length > 1 ? " on one date" : ""}`, ...(waitMode(d.options, s) === "off" ? { text: "Turn on the waitlist, or add more tickets if you have the room.", button: "Set up a waitlist", step: "waitlist" } : { text: "The waitlist is on. Add more tickets if you have the room.", button: "Edit tickets", step: "tickets" }) });
  const held = s.holds.reduce((n, h) => n + Number(h.count), 0);
  if (held) tips.push({ title: `${held} tickets are on hold`, text: "Release the ones you no longer need so people can book them.", button: "Review held tickets", step: "tickets", tab: "holds" });
  if (!s.promos.some((x) => x.kind === "code")) tips.push({ title: "Share a promo code", text: "Give past guests a reason to book early.", button: "Create a code", step: "tickets", tab: "promotions" });
  if (!s.addons.length) tips.push({ title: "Offer something extra", text: "Parking, food or merchandise can be added to each booking.", button: "Create an add-on", step: "tickets", tab: "add-ons" });
  if (!d.overview.trim()) tips.push({ title: "Tell people what to expect", text: "The event page has no overview yet.", button: "Write the overview", step: "page" });
  if (!d.faqs.length) tips.push({ title: "Answer common questions", text: "Parking, entry and age limits are what guests ask most.", button: "Add questions", step: "page" });
  if (!d.pub.tags.length) tips.push({ title: "Add tags", text: "They help people find the event when they search.", button: "Add tags", step: "publish" });
  if (P.stateOf(d.pub, now) === "published" && !sum.orders) tips.unshift({ title: "Get your first booking", text: "Copy the event link and send it to people you know.", button: "Check the event page", step: "page" });
  return (
    <section>
      <header><h2>What to do next</h2></header>
      {tips.length ? <ul>{tips.slice(0, 4).map((x) => <li key={x.title}><div><strong>{x.title}</strong><p>{x.text}</p><button type="button" className={tix.link} onClick={() => onGo(x.step, x.tab)}>{x.button}</button></div></li>)}</ul> : <p className={b.note}>Everything looks good. Nothing to do right now.</p>}
    </section>
  );
}

export function Find({ q, setQ, label, button, disabled, onSave }: { q: string; setQ: (v: string) => void; label: string; button: string; disabled: boolean; onSave: () => void }) {
  return <div className={`${styles.link} ${styles.find}`}><div className={styles.grow}><Field label={label} value={q} set={setQ} /></div><button type="button" className="btn outline sm" disabled={disabled} onClick={onSave}>{button}</button></div>;
}
