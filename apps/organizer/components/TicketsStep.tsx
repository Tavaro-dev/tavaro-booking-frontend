"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_TICKETS } from "@tavaro/core/rules";
import { loadSettings } from "@/lib/settings";
import * as X from "@/lib/tax";
import * as T from "@/lib/tickets";
import { Paged } from "./Pages";
import b from "./builder.module.css";
import page from "./page.module.css";
import styles from "./tickets.module.css";

// FRONT END ONLY: every change is kept in this browser's draft. Nothing is on sale yet.
type Tab = "tickets" | "add-ons" | "donations" | "promotions" | "holds" | "settings"; // also the name in the address
const TABS: [Tab, string][] = [["tickets", "Tickets"], ["promotions", "Promotions"], ["add-ons", "Add-ons"], ["donations", "Donations"], ["holds", "Held tickets"], ["settings", "Settings"]];
type Panel =
  | { is: "ticket"; x: T.Ticket } | { is: "section"; x: T.Section } | { is: "capacity"; x: { capacity: string; capacityAlert: boolean } }
  | { is: "addon"; x: T.Addon } | { is: "donation"; x: T.Donation } | { is: "promo"; x: T.Promo } | { is: "hold"; x: T.Hold };

const KINDS: { kind: T.Kind; title: string; text: string }[] = [
  { kind: "paid", title: "Paid", text: "A ticket people pay a set price for." },
  { kind: "free", title: "Free", text: "A ticket no one has to pay for." },
  { kind: "donation", title: "Pay what you want", text: "Guests choose the amount for their ticket." },
];
const PROMOS: { kind: T.PromoKind; title: string; text: string }[] = [
  { kind: "code", title: "Promo code", text: "Share a code for a discount, or to unlock hidden tickets." },
  { kind: "standard", title: "Standard discount", text: "Every guest gets it. It shows on your event page." },
  { kind: "quantity", title: "Quantity discount", text: "Money off when someone books a minimum number of tickets." },
  { kind: "bxgy", title: "Buy more, pay less", text: "For example, get 4 tickets for the price of 3." },
];
const promoTitle = (k: T.PromoKind) => PROMOS.find((p) => p.kind === k)!.title;

const put = <X extends { id: string }>(list: X[], x: X) => (list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? x : y)) : [...list, x]);

/** Step 2. `sold` is how many of each ticket are gone, or null when only the booking system knows, and `missing` is what stops these tickets from going on sale. */
export function TicketsStep({ s, dates, start, live, sold, missing, tab: at, onTab, onChange, onNext, onPreview, tax }: { s: T.Setup; /** An event that repeats has this many, each with the full number of places. `sold` is then the busiest one. */ dates: number; start: string; live: boolean; sold: Record<string, number> | null; missing: string[]; tab: string; onTab: (tab: string) => void; onChange: (s: T.Setup) => void; onNext: () => void; onPreview: () => void; tax: X.Tax }) {
  const tab = TABS.find(([t]) => t === at)?.[0] ?? "tickets";
  const [panel, setPanel] = useState<Panel | null>(null);
  const [last, setLast] = useState<{ text: string; undo?: T.Setup; tab: Tab } | null>(null);
  const said = last?.tab === tab ? last : null; // a message belongs to the tab it was about
  const setSaid = (x: { text: string; undo?: T.Setup } | null) => setLast(x && { ...x, tab });
  const [now] = useState(T.indiaNow);
  const say = (next: T.Setup, text: string, undo?: T.Setup) => { onChange(next); setSaid({ text, undo }); };
  const drop = (next: T.Setup, name: string) => say(next, `${name} removed.`, s);
  const without = (key: "addons" | "donations" | "promos" | "holds", id: string, name: string) => drop({ ...s, [key]: (s[key] as { id: string }[]).filter((x) => x.id !== id) }, name);
  const nameOf = (id: string) => s.tickets.find((t) => t.id === id)?.name ?? "";

  /** Checks what is in the side panel, then keeps it. Returns what to fix. */
  const save = (p: Panel): string => {
    const error =
      p.is === "ticket" ? T.checkTicket(p.x, s, start)
      : p.is === "section" ? T.checkSection(p.x, s)
      : p.is === "addon" ? T.checkAddon(p.x, start)
      : p.is === "donation" ? T.checkDonation(p.x, start)
      : p.is === "promo" ? T.checkPromo(p.x, s, start)
      : p.is === "hold" ? T.checkHold(p.x, s)
      : p.x.capacity.trim() && !/^[1-9]\d{0,5}$/.test(p.x.capacity.trim()) ? "Capacity must be a whole number, or empty to match your tickets." : "";
    if (error) return error;
    const next: T.Setup =
      p.is === "ticket" ? { ...s, tickets: put(s.tickets, p.x) }
      : p.is === "section" ? { ...s, sections: put(s.sections, p.x) }
      : p.is === "addon" ? { ...s, addons: put(s.addons, p.x) }
      : p.is === "donation" ? { ...s, donations: put(s.donations, p.x) }
      : p.is === "promo" ? { ...s, promos: put(s.promos, p.x) }
      : p.is === "hold" ? { ...s, holds: put(s.holds, p.x) }
      : { ...s, ...p.x };
    const short = next.tickets.find((t) => Number(t.quantity) - T.heldOf(next, t.id) < (sold?.[t.id] ?? 0));
    if (short) return `${sold![short.id]} of ${short.name} are already sold. ${p.is === "hold" ? "Hold fewer." : "Set a higher quantity."}`;
    say(next, p.is === "capacity" ? "Capacity saved." : `${p.x.name} saved.`);
    setPanel(null);
    return "";
  };

  const move = (i: number, by: number) => { const t = [...s.tickets]; [t[i], t[i + by]] = [t[i + by], t[i]]; onChange({ ...s, tickets: t }); };
  const copy = (t: T.Ticket) => {
    let name = `${t.name} copy`;
    for (let n = 2; s.tickets.some((x) => x.name === name); n++) name = `${t.name} copy ${n}`;
    setPanel({ is: "ticket", x: { ...t, id: T.newTicket(t.kind).id, name } });
  };
  const saleText = (x: { from: string; to: string }) => {
    const state = T.saleState(x, start, now);
    return state === "later" ? `Sales start ${T.showTime(x.from)}` : state === "ended" ? "Sales have ended" : `${live ? "On sale now" : "On sale once published"}${x.to ? `, until ${T.showTime(x.to)}` : ""}`;
  };
  const people = T.places(s);
  const names = (section: string) => s.tickets.filter((t) => t.section === section);
  const add: Partial<Record<Tab, [string, () => void]>> = {
    tickets: ["Add ticket", () => setPanel({ is: "ticket", x: { ...T.newTicket("paid"), coverFee: loadSettings().coverFee, name: "" } })],
    "add-ons": ["Add an add-on", () => setPanel({ is: "addon", x: T.newAddon() })],
    donations: ["Add a donation", () => setPanel({ is: "donation", x: T.newDonation() })],
    promotions: ["Add a promotion", () => document.getElementById("promotions")?.scrollIntoView({ block: "center" })],
    holds: ["Hold tickets", () => setPanel({ is: "hold", x: T.newHold(s.tickets[0].id) })],
  };
  const count: Record<Tab, number> = { tickets: s.tickets.length, "add-ons": s.addons.length, donations: s.donations.length, promotions: s.promos.length, holds: s.holds.length, settings: 0 };

  return (
    <div className={b.main}>
      <div className={b.topbar}>
        <h1 className="display-3">{live ? "Tickets" : "Add tickets"}</h1>
        <div>
          <button type="button" className="btn outline sm" onClick={onPreview}>Preview</button>
          {count[tab] > 0 && add[tab] && <button type="button" className="btn solid sm" onClick={add[tab][1]}>{add[tab][0]}</button>}
        </div>
      </div>

      <div className={styles.tabs} role="group" aria-label="Ticket set-up">
        {TABS.map(([t, label]) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => { onTab(t); setSaid(null); }}>{label}{count[t] > 0 && <span className={styles.count}> {count[t]}</span>}</button>)}
      </div>

      <p className={styles.said} role="status" data-on={said ? "" : undefined}>
        {said?.text}
        {said?.undo && <button type="button" onClick={() => { onChange(said.undo!); setSaid({ text: "Put back." }); }}>Undo</button>}
      </p>

      {tab === "tickets" && !s.tickets.length && (
        <>
          <p className={b.note}>Choose your first ticket. You can add more after it.</p>
          <div className={styles.picks}>
            {KINDS.map((k) => <Pick key={k.kind} icon={k.kind} title={k.title} text={k.text} onClick={() => setPanel({ is: "ticket", x: { ...T.newTicket(k.kind), coverFee: k.kind !== "free" && loadSettings().coverFee } })} />)}
          </div>
        </>
      )}

      {tab === "tickets" && s.tickets.length > 0 && (
        <>
          <ul className={styles.stubs}>
            {s.tickets.map((t, i) => {
              const held = T.heldOf(s, t.id);
              const shown = T.shownPrice(t, s, start, now);
              const taxed = X.withTax(tax, t, shown);
              const less = t.kind === "paid" && shown < Number(t.price);
              const all = Number(t.quantity) - held;
              const gone = sold?.[t.id] ?? 0;
              return (
                <Stub key={t.id} name={t.name} line={t.hidden ? "Hidden. Only a promo code shows it." : saleText(t)}
                  facts={[
                    live && sold ? `${gone.toLocaleString("en-IN")} of ${all.toLocaleString("en-IN")} sold${dates > 1 ? " on your busiest date" : ""}` : `${all.toLocaleString("en-IN")} available${dates > 1 ? " on each date" : ""}`, held > 0 && `${held} held back`, Number(t.admits) > 1 && `Lets in ${t.admits} people`,
                    t.section && `In ${s.sections.find((x) => x.id === t.section)?.name}`, t.waitlist && "Waitlist on",
                  ]}
                  full={live && sold && all ? gone / all : undefined}
                  was={less ? T.priceLabel(t) : ""} big={less ? T.rupees(shown) : T.priceLabel(t)} small={taxed.gst ? `+ ${T.rupees(taxed.gst)} GST` : ""}
                  onEdit={() => setPanel({ is: "ticket", x: t })} onCopy={() => copy(t)}
                  onRemove={() => (gone ? setSaid({ text: `${t.name} can't be removed because ${gone} ${gone === 1 ? "is" : "are"} already sold. To stop selling it, edit it and set when sales end.` }) : drop(T.removeTicket(s, t.id), t.name))}>
                  {s.tickets.length > 1 && (
                    <span className={`${styles.order} ${styles.across}`}>
                      <button type="button" aria-label={`Move ${t.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                      <button type="button" aria-label={`Move ${t.name} down`} disabled={i === s.tickets.length - 1} onClick={() => move(i, 1)}>↓</button>
                    </span>
                  )}
                </Stub>
              );
            })}
          </ul>

          <Part id="places" title="Places" text={`How many people can come in${dates > 1 ? ` on each of your ${dates} dates` : ""}.`}>
            <div className={styles.room}>
              <p><strong>{T.capacity(s).toLocaleString("en-IN")} people</strong>
                {!s.capacity.trim() ? "The same as your tickets let in." : Number(s.capacity) < people ? `Your tickets could let in ${people.toLocaleString("en-IN")}, so the event sells out before they do.` : "Sales stop at this number."}</p>
              <button type="button" className={styles.link} onClick={() => setPanel({ is: "capacity", x: { capacity: s.capacity, capacityAlert: s.capacityAlert } })}>Change the limit</button>
            </div>
            <div className={`${page.adder} ${styles.sections}`}>
              <h3>Sections</h3>
              {!s.sections.length && <p className={b.note} style={{ marginTop: 6 }}>For tickets that share the same places, such as a floor or a balcony.</p>}
              {s.sections.length > 0 && (
                <ul>{s.sections.map((x) => {
                  const own = names(x.id);
                  const could = own.reduce((n, t) => n + Number(t.quantity) * Number(t.admits), 0);
                  return (
                    <li key={x.id}>
                      <span><strong>{x.name}, {Number(x.capacity).toLocaleString("en-IN")} places</strong>{!own.length ? "No ticket uses it yet. Edit a ticket to choose it." : `For ${own.map((t) => t.name).join(", ")}.${could > Number(x.capacity) ? ` They could let in ${could.toLocaleString("en-IN")}, so sales stop when the places are full.` : ""}`}</span>
                      <Actions name={x.name} onEdit={() => setPanel({ is: "section", x })} onRemove={() => drop(T.removeSection(s, x.id), x.name)} />
                    </li>
                  );
                })}</ul>
              )}
              <button type="button" className="btn outline sm" style={{ marginTop: 16 }} onClick={() => setPanel({ is: "section", x: T.newSection() })}>Add a section</button>
            </div>
          </Part>
        </>
      )}

      {tab === "add-ons" && (s.addons.length ? (
        <ul className={styles.stubs}>{s.addons.map((a) => (
          <Stub key={a.id} name={a.name} line={a.hidden ? "Hidden from guests" : saleText(a)} facts={[`${a.quantity} available`, a.needs && `Only with ${nameOf(a.needs)}`]} big={Number(a.price) ? T.rupees(Number(a.price)) : "Free"}
            onEdit={() => setPanel({ is: "addon", x: a })} onRemove={() => without("addons", a.id, a.name)} />
        ))}</ul>
      ) : <Blank icon="addon" title="Anything else to sell?" text="Offer extras with the ticket, like parking, food or merchandise." button={add[tab]![0]} onClick={add[tab]![1]} />)}

      {tab === "donations" && (s.donations.length ? (
        <ul className={styles.stubs}>{s.donations.map((d) => (
          <Stub key={d.id} name={d.name} line={saleText(d)} facts={[d.description]} big={T.rupees(Number(d.amount))} small={d.mode === "fixed" ? "Set amount" : "Suggested"}
            onEdit={() => setPanel({ is: "donation", x: d })} onRemove={() => without("donations", d.id, d.name)} />
        ))}</ul>
      ) : <Blank icon="donation" title="Let guests add a donation" text="It is a separate step when booking, and does not give entry to the event." button={add[tab]![0]} onClick={add[tab]![1]} />)}

      {tab === "promotions" && (
        <>
          {s.promos.length > 0 && (
            <Paged className={styles.stubs}>{s.promos.map((p) => {
              const none = !p.all && !p.to.length;
              const state = T.promoState(p, start, now);
              const until = p.until ? `, until ${T.showTime(p.until)}` : "";
              const [big, small] = T.promoStub(p);
              return (
                <Stub key={p.id} name={p.name} line={none ? "Off. Edit it to choose a ticket." : state === "later" ? `Starts ${T.showTime(p.from)}` : state === "ended" ? "Ended" : `${live ? "On now" : "On once published"}${until}`}
                  facts={[promoTitle(p.kind), !none && (p.all ? "All tickets" : p.to.map(nameOf).join(", ")), p.limit.trim() && `First ${p.limit} tickets`]} big={big} small={small}
                  onEdit={() => setPanel({ is: "promo", x: p })} onRemove={() => without("promos", p.id, p.name)} />
              );
            })}</Paged>
          )}
          <h2 id="promotions" className={styles.more}>{s.promos.length ? "Add another" : "Choose a promotion"}</h2>
          {!s.tickets.length && <p className={b.note}>Add a ticket first, then come back to discount it.</p>}
          <div className={styles.picks} data-two="">
            {PROMOS.map((p) => <Pick key={p.kind} icon={p.kind} title={p.title} text={p.text} disabled={!s.tickets.length} onClick={() => setPanel({ is: "promo", x: T.newPromo(p.kind) })} />)}
          </div>
        </>
      )}

      {tab === "holds" && (s.holds.length ? (
        <ul className={styles.stubs}>{s.holds.map((h) => (
          <Stub key={h.id} name={h.name} line={nameOf(h.ticket)} facts={["Off sale until you release them"]} big={h.count} small="held back" remove="Release" onEdit={() => setPanel({ is: "hold", x: h })} onRemove={() => without("holds", h.id, h.name)} />
        ))}</ul>
      ) : <Blank icon="hold" title="Keep some tickets back" text={s.tickets.length ? "Hold tickets for press, family or sponsors. Release them whenever you like." : "Add a ticket first, then hold some of them for press, family or sponsors."} button={add[tab]![0]} disabled={!s.tickets.length} onClick={add[tab]![1]} />)}

      {tab === "settings" && <Settings s={s} start={dates > 1 ? "" : start} each={dates > 1} onChange={onChange} />}

      <div className={page.foot}>
        <p>{missing.length ? <><strong>{missing.length === 1 ? "1 thing" : `${missing.length} things`} to do here</strong>{missing.join(" ")}</> : <><strong>{s.tickets.length} {s.tickets.length === 1 ? "ticket" : "tickets"}, up to {T.capacity(s).toLocaleString("en-IN")} people{dates > 1 && " on each date"}</strong>Saved as you go.</>}</p>
        <button type="button" className="btn solid sm" disabled={!s.tickets.length} onClick={onNext}>Continue to publish</button>
      </div>

      {panel && <Side panel={panel} s={s} start={start} tax={tax} onSave={save} onClose={() => setPanel(null)} />}
    </div>
  );
}

/** One thing to sell or give, drawn as a ticket: what it is, and what it costs on the torn-off end. `full` is the share sold, from 0 to 1. */
function Stub({ name, line, facts, full, was, big, small, children, ...actions }: { name: string; line: string; facts: (string | false)[]; full?: number; was?: string; big: string; small?: string; children?: React.ReactNode; remove?: string; onEdit: () => void; onCopy?: () => void; onRemove: () => void }) {
  return (
    <li className={styles.ticket}>
      <div className={styles.body}>
        <h2>{name}</h2>
        <p>{line}</p>
        {full !== undefined && <span className={styles.meter} aria-hidden="true"><i style={{ width: `${Math.min(100, full * 100)}%` }} /></span>}
        <ul className={styles.facts}>{facts.filter(Boolean).map((f) => <li key={String(f)}>{f}</li>)}</ul>
        <div className={styles.tools}><Actions name={name} {...actions} />{children}</div>
      </div>
      <div className={styles.stub}>{was && <s>{was}</s>}<strong>{big}</strong>{small && <small>{small}</small>}</div>
    </li>
  );
}

function Actions({ name, remove = "Remove", onEdit, onCopy, onRemove }: { name: string; remove?: string; onEdit: () => void; onCopy?: () => void; onRemove: () => void }) {
  return (
    <span className={styles.actions}>
      <button type="button" className={styles.link} aria-label={`Edit ${name}`} onClick={onEdit}>Edit</button>
      {onCopy && <button type="button" className={styles.link} aria-label={`Copy ${name}`} onClick={onCopy}>Copy</button>}
      <button type="button" className={styles.link} aria-label={`${remove} ${name}`} onClick={onRemove}>{remove}</button>
    </span>
  );
}

const ICONS: Record<string, React.ReactNode> = {
  close: <path d="M6 6l12 12M18 6 6 18" />,
  paid: <><path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z" /><path d="M14 6v2.5M14 11v2M14 15.500V18" /></>,
  free: <><circle cx="12" cy="12" r="8" /><path d="m8.500 12.200 2.400 2.400 4.600-5" /></>,
  donation: <path d="M12 19s-7-4.400-7-9.400A3.900 3.900 0 0 1 12 7.300a3.900 3.900 0 0 1 7 2.300C19 14.600 12 19 12 19z" />,
  addon: <><path d="M5 9h14l-1 10H6z" /><path d="M9 9V7.500a3 3 0 0 1 6 0V9" /></>,
  hold: <><rect x="6" y="11" width="12" height="8" /><path d="M9 11V8.500a3 3 0 0 1 6 0V11" /></>,
  code: <><path d="M9 7 4 12l5 5M15 7l5 5-5 5" /></>,
  standard: <><path d="M4 5h7l9 9-6 6-9-9z" /><circle cx="8.500" cy="9" r="1" /></>,
  quantity: <><circle cx="9" cy="9" r="3" /><path d="M3.500 19a5.500 5.500 0 0 1 11 0M15 6.500a3 3 0 0 1 0 5.200M17 14.500a5.500 5.500 0 0 1 3.500 4.500" /></>,
  bxgy: <><rect x="5" y="10" width="14" height="9" /><path d="M4 7h16v3H4zM12 7v12M12 7c-4 0-4-3.500-2-3.500S12 7 12 7s0-3.500 2-3.500S16 7 12 7z" /></>,
};
export const Icon = ({ of }: { of: string }) => <svg className={styles.icon} viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[of]}</svg>;

function Pick({ icon, title, text, disabled, onClick }: { icon: string; title: string; text: string; disabled?: boolean; onClick: () => void }) {
  return <button type="button" className={`${styles.ticket} ${styles.pick}`} disabled={disabled} onClick={onClick}><span className={styles.body}><strong>{title}</strong><span>{text}</span></span><span className={styles.stub}><Icon of={icon} /></span></button>;
}

function Blank({ icon, title, text, button, disabled, onClick }: { icon: string; title: string; text: string; button: string; disabled?: boolean; onClick: () => void }) {
  return <section className={styles.blank}><Icon of={icon} /><h2>{title}</h2><p>{text}</p><button type="button" className="btn solid sm" disabled={disabled} onClick={onClick}>{button}</button></section>;
}

function Settings({ s, start, each, onChange }: { s: T.Setup; start: string; each: boolean; onChange: (s: T.Setup) => void }) {
  const set = (part: Partial<T.Setup>) => onChange({ ...s, ...part });
  return (
    <>
      <Part id="shown" title="On the event page" text="What guests see around your tickets.">
        <Switch label="Show how many tickets are left" on={s.showLeft} set={(showLeft) => set({ showLeft })} />
        <Radios label="Booking button" value={s.button} set={(button) => set({ button })} options={[["Book tickets", "Book tickets", "For events people buy tickets to"], ["Reserve a spot", "Reserve a spot", "For free events and registrations"]]} />
        <label className={b.field}>Message after sales end
          <textarea rows={3} maxLength={300} value={s.endedNote} onChange={(e) => set({ endedNote: e.target.value })} placeholder="Bookings are closed. See our other events." />
        </label>
      </Part>
      <Part id="resale" title="Stop resale" text="Tickets are harder to resell when the QR code arrives close to the event.">
        <Radios label="Send the QR code" value={s.qr} set={(qr) => set({ qr })} options={[
          ["now", "Right after booking", "The usual choice"],
          ["48", "48 hours before the event", start ? T.showTime(T.hoursBefore(start, 48)) : each ? "Counted from the date each guest booked" : "Set the event date to see when"],
          ["24", "24 hours before the event", start ? T.showTime(T.hoursBefore(start, 24)) : each ? "Counted from the date each guest booked" : "Set the event date to see when"],
        ]} />
      </Part>
    </>
  );
}

/* ---------- The side panel ---------- */

const TITLES: Record<Panel["is"], string> = { ticket: "Ticket", section: "Section", capacity: "Event capacity", addon: "Add-on", donation: "Donation", promo: "Promotion", hold: "Hold" };

function Side({ panel, s, start, tax, onSave, onClose }: { panel: Panel; s: T.Setup; start: string; tax: X.Tax; onSave: (p: Panel) => string | Promise<string>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [p, setP] = useState(panel);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const old = [...s.tickets, ...s.sections, ...s.addons, ...s.donations, ...s.promos, ...s.holds].some((x) => "id" in panel.x && x.id === panel.x.id);
  const title = p.is === "promo" ? promoTitle(p.x.kind) : TITLES[p.is];
  useEffect(() => { ref.current?.showModal(); }, []);
  const set = (part: object) => { setP((old) => ({ ...old, x: { ...old.x, ...part } }) as Panel); setError(""); };
  return (
    <dialog ref={ref} className={styles.side} onClose={onClose} aria-labelledby="side-title">
      <form noValidate onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(await onSave(p)); setBusy(false); }}>
        <header><h2 id="side-title">{p.is === "capacity" ? title : `${old ? "Edit" : "New"} ${title.toLowerCase()}`}</h2><button type="button" className={styles.close} aria-label="Close" onClick={() => ref.current?.close()}><Icon of="close" /></button></header>
        <div className={styles.fields}>
          {p.is === "ticket" && <TicketFields x={p.x} s={s} tax={tax} set={set} />}
          {p.is === "section" && <><Field label="Name" value={p.x.name} max={50} set={(name) => set({ name })} placeholder="Balcony" /><Field label="Places" number value={p.x.capacity} set={(capacity) => set({ capacity })} hint="Every ticket type in this section draws from these places. Choose the section when you add or edit a ticket." /></>}
          {p.is === "capacity" && <><p>The most people your event can take. Bookings stop when it is reached, even if some tickets are left.</p><Field label="People" number value={p.x.capacity} placeholder={String(T.places(s))} set={(capacity) => set({ capacity })} hint={`Leave empty to match your tickets: ${T.places(s)} people.`} /><Switch label="Email me when the event sells out" on={p.x.capacityAlert} set={(capacityAlert) => set({ capacityAlert })} /></>}
          {p.is === "addon" && <AddonFields x={p.x} s={s} set={set} />}
          {p.is === "donation" && <DonationFields x={p.x} set={set} />}
          {p.is === "promo" && <PromoFields x={p.x} s={s} start={start} set={set} />}
          {p.is === "hold" && <><Field label="Who is it for?" value={p.x.name} max={50} set={(name) => set({ name })} placeholder="Press" /><Select label="Ticket" value={p.x.ticket} set={(ticket) => set({ ticket })} options={s.tickets.map((t) => [t.id, t.name])} /><Field label="How many" number value={p.x.count} set={(count) => set({ count })} hint="These come off sale until you release the hold." /></>}
        </div>
        <footer>
          <p role="alert">{error}</p>
          <button type="button" className="btn outline sm" onClick={() => ref.current?.close()}>Cancel</button>
          <button type="submit" className="btn solid sm" disabled={busy}>{busy ? "Saving..." : "Save"}</button>
        </footer>
      </form>
    </dialog>
  );
}

/** The same ticket panel as the event builder, for a ticket already in the booking system. */
export function TicketSide({ ticket, s, start, tax, onSave, onClose }: { ticket: T.Ticket; s: T.Setup; start: string; tax: X.Tax; onSave: (ticket: T.Ticket) => string | Promise<string>; onClose: () => void }) {
  return <Side panel={{ is: "ticket", x: ticket }} s={s} start={start} tax={tax} onSave={(p) => (p.is === "ticket" ? onSave(p.x) : "")} onClose={onClose} />;
}

type Set = (part: object) => void;

function TicketFields({ x, s, tax, set }: { x: T.Ticket; s: T.Setup; tax: X.Tax; set: Set }) {
  const taxed = X.withTax(tax, { ...x, gst: x.gst !== false }, Number(x.price) || 0);
  return (
    <>
      <div className={b.tabs} style={{ marginTop: 0 }} role="group" aria-label="Kind of ticket">
        {KINDS.map((k) => <button key={k.kind} type="button" className={b.tab} aria-pressed={x.kind === k.kind} onClick={() => set({ kind: k.kind })}>{k.title}</button>)}
      </div>
      <Field label="Name" value={x.name} max={50} set={(name) => set({ name })} placeholder="Early Bird" />
      <Pair>
        <Field label="Quantity" number value={x.quantity} set={(quantity) => set({ quantity })} />
        {x.kind === "free" ? <Field label="Price" value="Free" disabled set={() => {}} /> : <Field label={x.kind === "paid" ? "Price, ₹" : "Lowest amount, ₹"} money value={x.price} set={(price) => set({ price })} placeholder={x.kind === "paid" ? "800" : "Any"} />}
      </Pair>
      {x.kind !== "free" && <Check label="I'll pay the Razorpay fee" hint="The guest pays the ticket price only. Leave this off to add the Razorpay fee at checkout." on={x.coverFee} set={(coverFee) => set({ coverFee })} />}
      {x.kind !== "free" && <Switch label="Charge GST on this ticket" on={x.gst !== false} set={(gst) => set({ gst })} />}
      {x.kind !== "free" && tax.on && x.gst !== false && Number(x.price) > 0 && <p className={b.note}>{taxed.gst ? `${T.rupees(taxed.base)} + ${T.rupees(taxed.gst)} GST = ${T.rupees(taxed.total)}` : "GST is on for this event, but this ticket is not charged it."}</p>}
      {x.kind !== "free" && !tax.on && <p className={b.note}>This ticket can have GST on. Turn GST on in <a href="/settings?tab=payments">Settings, Payments</a> to charge it. Guests will then see GST separately from the ticket price.</p>}
      <Field label="People per ticket" number value={x.admits} set={(admits) => set({ admits })} hint="1 for a normal ticket, 2 for a couple pass, more for a group or table." />
      {s.sections.length > 0 && <Select label="Section" value={x.section} set={(section) => set({ section })} options={[["", "No section"], ...s.sections.map((y): [string, string] => [y.id, y.name])]} />}
      <Times from={x.from} to={x.to} set={set} />
      <Switch label="Waitlist when sold out" on={x.waitlist} set={(waitlist) => set({ waitlist })} />
      <Switch label="Email me when this ticket sells out" on={x.alert} set={(alert) => set({ alert })} />
      <details className={styles.adv}>
        <summary>Advanced settings</summary>
        <div className={styles.fields}>
          <Area label="Description" value={x.description} max={200} set={(description) => set({ description })} placeholder="What this ticket includes" />
          <Select label="Who can see it" value={x.hidden ? "1" : ""} set={(v) => set({ hidden: !!v })} options={[["", "Everyone"], ["1", "Only guests with a promo code"]]} />
          <PerOrder x={x} set={set} />
          <Select label="Where it is sold" value={x.channel} set={(channel) => set({ channel })} options={["Everywhere", "Online only", "At the door only"].map((c) => [c, c])} />
          <Check label="Show guests when sales end" on={x.showEnd} set={(showEnd) => set({ showEnd })} />
          <Check label="E-ticket by email" on={x.eticket} set={(eticket) => set({ eticket })} />
          <Check label="Collect at the venue" on={x.pickup} set={(pickup) => set({ pickup })} />
          <Field label="Check-in opens, minutes before start" number value={x.checkIn} set={(checkIn) => set({ checkIn })} placeholder="Any time" hint="Stops guests with this ticket from entering too early." />
        </div>
      </details>
    </>
  );
}

function AddonFields({ x, s, set }: { x: T.Addon; s: T.Setup; set: Set }) {
  return (
    <>
      <Field label="Name" value={x.name} max={50} set={(name) => set({ name })} placeholder="Valet parking" />
      <Pair><Field label="Quantity" number value={x.quantity} set={(quantity) => set({ quantity })} /><Field label="Price, ₹" money value={x.price} set={(price) => set({ price })} placeholder="Free" /></Pair>
      <Area label="Description" value={x.description} max={200} set={(description) => set({ description })} />
      <Select label="Who can buy it" value={x.needs} set={(needs) => set({ needs })} options={[["", "Anyone with a ticket"], ...s.tickets.map((t): [string, string] => [t.id, `Only with ${t.name}`])]} />
      <PerOrder x={x} set={set} />
      <Times from={x.from} to={x.to} set={set} />
      <Area label="Note for the confirmation email" value={x.note} max={300} set={(note) => set({ note })} placeholder="How to collect or use it" />
      <Check label="Hide it from guests for now" on={x.hidden} set={(hidden) => set({ hidden })} />
    </>
  );
}

function DonationFields({ x, set }: { x: T.Donation; set: Set }) {
  return (
    <>
      <p>Guests see this as a separate step when booking. It does not give entry to the event.</p>
      <Field label="Name" value={x.name} max={40} set={(name) => set({ name })} />
      <Area label="Description" value={x.description} max={300} set={(description) => set({ description })} placeholder="What the donation supports" />
      <Radios label="Amount" value={x.mode} set={(mode) => set({ mode })} options={[["fixed", "Set an amount", "Every donation is the same"], ["suggested", "Suggest an amount", "Guests can change it"]]} />
      <Field label={x.mode === "fixed" ? "Amount, ₹" : "Suggested amount, ₹"} money value={x.amount} set={(amount) => set({ amount })} placeholder="500" />
      <Times from={x.from} to={x.to} set={set} />
    </>
  );
}

function PromoFields({ x, s, start, set }: { x: T.Promo; s: T.Setup; start: string; set: Set }) {
  const count = x.kind === "bxgy" ? Number(x.get) : x.kind === "quantity" ? Number(x.minTickets) : 1;
  const sample = s.tickets.find((t) => t.kind === "paid" && (x.all || x.to.includes(t.id)));
  const unlockOnly = x.kind === "code" && x.reveal && !x.off.trim();
  const problem = T.checkPromo({ ...x, name: "ok-" + x.id }, s, start); // the sums only make sense once the numbers do
  return (
    <>
      <Field label={x.kind === "code" ? "Code" : "Name"} value={x.name} max={30} set={(name) => set({ name: x.kind === "code" ? name.toUpperCase() : name })} placeholder={x.kind === "code" ? "DIWALI20" : "Early booking"} hint={x.kind === "code" ? "Guests type this when booking." : "Only you see this name."} />
      {x.kind === "bxgy" ? (
        <>
          <div className={b.pills} style={{ marginTop: 0 }}>{[["3", "2"], ["4", "3"], ["5", "4"], ["6", "5"]].map(([get, pay]) => <button key={get} type="button" className={b.pill} data-on={x.get === get && x.pay === pay ? "" : undefined} onClick={() => set({ get, pay })}>{get} for {pay}</button>)}</div>
          <Pair><Field label="Tickets they get" number value={x.get} set={(get) => set({ get })} /><Field label="Tickets they pay for" number value={x.pay} set={(pay) => set({ pay })} /></Pair>
        </>
      ) : (
        <>
          {x.kind === "quantity" && <Field label="Minimum tickets" number value={x.minTickets} set={(minTickets) => set({ minTickets })} />}
          <Radios label="Discount" row value={x.unit} set={(unit) => set({ unit })} options={[["percent", "Percent"], ["amount", "Rupees"]]} />
          <Field label={x.unit === "percent" ? "Percent off" : "Rupees off each ticket"} money value={x.off} set={(off) => set({ off })} />
          {x.unit === "percent" && <div className={b.pills} style={{ marginTop: 0 }}>{["5", "10", "15", "20", "50"].map((n) => <button key={n} type="button" className={b.pill} data-on={x.off === n ? "" : undefined} onClick={() => set({ off: n })}>{n}%</button>)}</div>}
        </>
      )}
      {sample && !unlockOnly && !problem && <p className={styles.sum}>{sample.name}{count > 1 && `, ${count} tickets`}: <s>{T.rupees(Number(sample.price) * count)}</s> <strong>{T.rupees(T.totalWith(x, Number(sample.price), count))}</strong></p>}
      {x.kind === "code" && <Check label="Show hidden tickets to guests with this code" hint="Leave the discount empty if the code should only unlock them." on={x.reveal} set={(reveal) => set({ reveal })} />}
      <Radios label="Use it on" value={x.all ? "all" : "some"} set={(v) => set({ all: v === "all" })} options={[["all", "All tickets"], ["some", "Only certain tickets"]]} />
      {!x.all && <div className={styles.nest}>{s.tickets.map((t) => <Check key={t.id} label={t.name} on={x.to.includes(t.id)} set={(on) => set({ to: on ? [...x.to, t.id] : x.to.filter((i) => i !== t.id) })} />)}</div>}
      <Field label="Ticket limit" number value={x.limit} set={(limit) => set({ limit })} placeholder="No limit" hint="How many tickets can be booked with it in total." />
      <Moment label="Starts" value={x.from} set={(from) => set({ from })} hint="Empty means right away." />
      <Moment label="Ends" value={x.until} set={(until) => set({ until })} hint="Empty means when ticket sales end." />
    </>
  );
}

/* ---------- Fields ---------- */

/** One part of a page: what it is on the left, its boxes on the right. */
export function Part({ id, title, text, optional, children }: { id: string; title: string; text: string; optional?: boolean; children: React.ReactNode }) {
  return (
    <section id={id} className={page.part} aria-labelledby={`${id}-title`}>
      <header><h2 id={`${id}-title`}>{title}</h2><p>{text}{optional && " Optional."}</p></header>
      <div>{children}</div>
    </section>
  );
}

const Pair = ({ children }: { children: React.ReactNode }) => <div className={styles.pair}>{children}</div>;

export function Field({ label, value, set, max, number, money, hint, ...rest }: { label: string; value: string; set: (v: string) => void; max?: number; number?: boolean; money?: boolean; hint?: string; placeholder?: string; disabled?: boolean; name?: string; type?: string; readOnly?: boolean; "aria-invalid"?: boolean }) {
  return (
    <label className={b.field}><span className={styles.top}>{label}{max && <i>{value.length}/{max}</i>}</span>
      <input value={value} maxLength={max} inputMode={number ? "numeric" : money ? "decimal" : undefined} autoComplete="off" onChange={(e) => set(e.target.value)} {...rest} />
      {hint && <small className={styles.hint}>{hint}</small>}
    </label>
  );
}
export const Area = ({ label, value, max, set, placeholder }: { label: string; value: string; max: number; set: (v: string) => void; placeholder?: string }) => (
  <label className={b.field}><span className={styles.top}>{label}<i>{value.length}/{max}</i></span><textarea rows={3} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => set(e.target.value)} /></label>
);
export const Select = ({ label, value, set, options }: { label: string; value: string; set: (v: string) => void; options: (readonly [string, string] | string[])[] }) => (
  <label className={b.field}>{label}<select value={value} onChange={(e) => set(e.target.value)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
);
export const Moment = ({ label, value, set, hint }: { label: string; value: string; set: (v: string) => void; hint: string }) => (
  <label className={b.field}>{label}<input type="datetime-local" value={value} onChange={(e) => set(e.target.value)} /><small className={styles.hint}>{hint}</small></label>
);
const Times = ({ from, to, set }: { from: string; to: string; set: Set }) => (
  <><Moment label="Sales start" value={from} set={(v) => set({ from: v })} hint="Empty means as soon as you publish." /><Moment label="Sales end" value={to} set={(v) => set({ to: v })} hint="Empty means when the event starts." /></>
);
const PerOrder = ({ x, set }: { x: { min: string; max: string }; set: Set }) => (
  <Pair><Field label="Min per booking" number value={x.min} set={(min) => set({ min })} /><Field label="Max per booking" number value={x.max} set={(max) => set({ max })} hint={`Up to ${MAX_TICKETS}`} /></Pair>
);
export const Check = ({ label, hint, on, set }: { label: string; hint?: string; on: boolean; set: (v: boolean) => void }) => (
  <label className={styles.check}><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /><span>{label}{hint && <small>{hint}</small>}</span></label>
);
export const Switch = ({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) => (
  <label className={styles.switch}><span>{label}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} /></label>
);
export function Radios<V extends string>({ label, value, set, options, row }: { label: string; value: V; set: (v: V) => void; options: [V, string, string?][]; row?: boolean }) {
  return (
    <fieldset className={styles.radios} data-row={row ? "" : undefined}><legend>{label}</legend>
      {options.map(([v, t, hint]) => <label key={v} className={styles.check}><input type="radio" name={label} checked={value === v} onChange={() => set(v)} /><span>{t}{hint && <small>{hint}</small>}</span></label>)}
    </fieldset>
  );
}
