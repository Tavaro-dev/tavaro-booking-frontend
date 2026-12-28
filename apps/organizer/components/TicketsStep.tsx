"use client";

import { useState } from "react";
import { useSettings } from "./TeamSettings";
import * as X from "@/lib/tax";
import * as T from "@/lib/tickets";
import { Paged } from "./Pages";
import { Blank, PickTicket, Stub } from "./TicketCards";
import { TicketPlaces } from "./TicketPlaces";
import { TicketSettings } from "./TicketSettings";
import { KINDS, PROMOS, promoTitle, Side, type Panel } from "./TicketSide";
import ui from "./ui.module.css";
import styles from "./tickets.module.css";

// Every change goes into the draft. Guests see it once the event is published.
type Tab = "tickets" | "add-ons" | "donations" | "promotions" | "holds" | "settings"; // also the name in the address
const TABS: [Tab, string][] = [
  ["tickets", "Tickets"],
  ["promotions", "Promotions"],
  ["add-ons", "Add-ons"],
  ["donations", "Donations"],
  ["holds", "Held tickets"],
  ["settings", "Settings"],
];

/** Step 2. `sold` is how many of each ticket are gone, or null when only the booking system knows, and `missing` is what stops these tickets from going on sale. */
export function TicketsStep({
  s,
  dates,
  start,
  live,
  sold,
  missing,
  tab: at,
  onTab,
  onChange,
  onNext,
  onPreview,
  tax,
}: {
  s: T.Setup;
  /** An event that repeats has this many, each with the full number of places. `sold` is then the busiest one. */ dates: number;
  start: string;
  live: boolean;
  sold: Record<string, number> | null;
  missing: string[];
  tab: string;
  onTab: (tab: string) => void;
  onChange: (s: T.Setup) => void;
  onNext: () => void;
  onPreview: () => void;
  tax: X.Tax;
}) {
  const { coverFee } = useSettings();
  const tab = TABS.find(([t]) => t === at)?.[0] ?? "tickets";
  const [panel, setPanel] = useState<Panel | null>(null);
  const [last, setLast] = useState<{ text: string; undo?: T.Setup; tab: Tab } | null>(null);
  const said = last?.tab === tab ? last : null; // a message belongs to the tab it was about
  const setSaid = (x: { text: string; undo?: T.Setup } | null) => setLast(x && { ...x, tab });
  const [now] = useState(T.indiaNow);
  const say = (next: T.Setup, text: string, undo?: T.Setup) => {
    onChange(next);
    setSaid({ text, undo });
  };
  const drop = (next: T.Setup, name: string) => say(next, `${name} removed.`, s);
  const without = (key: "addons" | "donations" | "promos" | "holds", id: string, name: string) =>
    drop({ ...s, [key]: (s[key] as { id: string }[]).filter((x) => x.id !== id) }, name);
  const nameOf = (id: string) => s.tickets.find((t) => t.id === id)?.name ?? "";

  /** Checks what is in the side panel, then keeps it. Returns what to fix. */
  const save = (p: Panel): T.Fix => {
    const fix = T.checkItem(p, s, start);
    if (fix[0]) return fix;
    const next = T.withItem(s, p);
    const short = next.tickets.find((t) => Number(t.quantity) - T.heldOf(next, t.id) < (sold?.[t.id] ?? 0));
    if (short) return [`${sold![short.id]} of ${short.name} are already sold. ${p.is === "hold" ? "Hold fewer." : "Set a higher quantity."}`, p.is === "hold" ? "count" : "quantity"];
    say(next, p.is === "capacity" ? "Capacity saved." : `${p.x.name} saved.`);
    setPanel(null);
    return [""];
  };

  const move = (i: number, by: number) => {
    const t = [...s.tickets];
    [t[i], t[i + by]] = [t[i + by], t[i]];
    onChange({ ...s, tickets: t });
  };
  const copy = (t: T.Ticket) => {
    let name = `${t.name} copy`;
    for (let n = 2; s.tickets.some((x) => x.name === name); n++) name = `${t.name} copy ${n}`;
    setPanel({ is: "ticket", x: { ...t, id: T.newTicket(t.kind).id, name } });
  };
  const saleText = (x: { from: string; to: string }) => {
    const state = T.saleState(x, start, now);
    return state === "later"
      ? `Sales start ${T.showTime(x.from)}`
      : state === "ended"
        ? "Sales have ended"
        : `${live ? "On sale now" : "On sale once published"}${x.to ? `, until ${T.showTime(x.to)}` : ""}`;
  };
  const add: Partial<Record<Tab, [string, () => void]>> = {
    tickets: ["Add ticket", () => setPanel({ is: "ticket", x: { ...T.newTicket("paid"), coverFee, name: "" } })],
    "add-ons": ["Add an add-on", () => setPanel({ is: "addon", x: T.newAddon() })],
    donations: ["Add a donation", () => setPanel({ is: "donation", x: T.newDonation() })],
    promotions: ["Add a promotion", () => document.getElementById("promotions")?.scrollIntoView({ block: "center" })],
    holds: ["Hold tickets", () => setPanel({ is: "hold", x: T.newHold(s.tickets[0].id) })],
  };
  const count: Record<Tab, number> = {
    tickets: s.tickets.length,
    "add-ons": s.addons.length,
    donations: s.donations.length,
    promotions: s.promos.length,
    holds: s.holds.length,
    settings: 0,
  };

  return (
    <div className={ui.main}>
      <div className={ui.topbar}>
        <h1 className="display-3">{live ? "Tickets" : "Add tickets"}</h1>
        <div>
          <button type="button" className="btn outline sm" onClick={onPreview}>
            Preview
          </button>
          {count[tab] > 0 && add[tab] && (
            <button type="button" className="btn solid sm" onClick={add[tab][1]}>
              {add[tab][0]}
            </button>
          )}
        </div>
      </div>

      <div className={ui.tabs} role="group" aria-label="Ticket set-up">
        {TABS.map(([t, label]) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => {
              onTab(t);
              setSaid(null);
            }}
          >
            {label}
            {count[t] > 0 && <span className={styles.count}> {count[t]}</span>}
          </button>
        ))}
      </div>

      <p className={ui.said} role="status" data-on={said ? "" : undefined}>
        {said?.text}
        {said?.undo && (
          <button
            type="button"
            onClick={() => {
              onChange(said.undo!);
              setSaid({ text: "Put back." });
            }}
          >
            Undo
          </button>
        )}
      </p>

      {tab === "tickets" && !s.tickets.length && (
        <>
          <p className={ui.note}>Choose your first ticket. You can add more after it.</p>
          <div className={styles.picks}>
            {KINDS.map((k) => (
              <PickTicket
                key={k.kind}
                icon={k.kind}
                title={k.title}
                text={k.text}
                onClick={() => setPanel({ is: "ticket", x: { ...T.newTicket(k.kind), coverFee: k.kind !== "free" && coverFee } })}
              />
            ))}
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
                <Stub
                  key={t.id}
                  name={t.name}
                  line={t.hidden ? "Hidden. Only a promo code shows it." : saleText(t)}
                  facts={[
                    live && sold
                      ? `${gone.toLocaleString("en-IN")} of ${all.toLocaleString("en-IN")} sold${dates > 1 ? " on your busiest date" : ""}`
                      : `${all.toLocaleString("en-IN")} available${dates > 1 ? " on each date" : ""}`,
                    held > 0 && `${held} held back`,
                    Number(t.admits) > 1 && `Lets in ${t.admits} people`,
                    t.section && `In ${s.sections.find((x) => x.id === t.section)?.name}`,
                    t.waitlist && "Waitlist on",
                  ]}
                  full={live && sold && all ? gone / all : undefined}
                  was={less ? T.priceLabel(t) : ""}
                  big={less ? T.rupees(shown) : T.priceLabel(t)}
                  small={taxed.gst ? `+ ${T.rupees(taxed.gst)} GST` : ""}
                  onEdit={() => setPanel({ is: "ticket", x: t })}
                  onCopy={() => copy(t)}
                  onRemove={() =>
                    gone
                      ? setSaid({
                          text: `${t.name} can't be removed because ${gone} ${gone === 1 ? "is" : "are"} already sold. To stop selling it, edit it and set when sales end.`,
                        })
                      : drop(T.removeTicket(s, t.id), t.name)
                  }
                >
                  {s.tickets.length > 1 && (
                    <span className={`${styles.order} ${styles.across}`}>
                      <button type="button" aria-label={`Move ${t.name} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                        ↑
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${t.name} down`}
                        disabled={i === s.tickets.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        ↓
                      </button>
                    </span>
                  )}
                </Stub>
              );
            })}
          </ul>

          <TicketPlaces s={s} dates={dates} onEdit={setPanel} onRemove={drop} />
        </>
      )}

      {tab === "add-ons" &&
        (s.addons.length ? (
          <ul className={styles.stubs}>
            {s.addons.map((a) => (
              <Stub
                key={a.id}
                name={a.name}
                line={a.hidden ? "Hidden from guests" : saleText(a)}
                facts={[`${a.quantity} available`, a.needs && `Only with ${nameOf(a.needs)}`]}
                big={Number(a.price) ? T.rupees(Number(a.price)) : "Free"}
                onEdit={() => setPanel({ is: "addon", x: a })}
                onRemove={() => without("addons", a.id, a.name)}
              />
            ))}
          </ul>
        ) : (
          <Blank
            icon="addon"
            title="Anything else to sell?"
            text="Offer extras with the ticket, like parking, food or merchandise."
            button={add[tab]![0]}
            onClick={add[tab]![1]}
          />
        ))}

      {tab === "donations" &&
        (s.donations.length ? (
          <ul className={styles.stubs}>
            {s.donations.map((d) => (
              <Stub
                key={d.id}
                name={d.name}
                line={saleText(d)}
                facts={[d.description]}
                big={T.rupees(Number(d.amount))}
                small={d.mode === "fixed" ? "Set amount" : "Suggested"}
                onEdit={() => setPanel({ is: "donation", x: d })}
                onRemove={() => without("donations", d.id, d.name)}
              />
            ))}
          </ul>
        ) : (
          <Blank
            icon="donation"
            title="Let guests add a donation"
            text="It is a separate step when booking, and does not give entry to the event."
            button={add[tab]![0]}
            onClick={add[tab]![1]}
          />
        ))}

      {tab === "promotions" && (
        <>
          {s.promos.length > 0 && (
            <Paged className={styles.stubs}>
              {s.promos.map((p) => {
                const none = !p.all && !p.to.length;
                const state = T.promoState(p, start, now);
                const until = p.until ? `, until ${T.showTime(p.until)}` : "";
                const [big, small] = T.promoStub(p);
                return (
                  <Stub
                    key={p.id}
                    name={p.name}
                    line={
                      none
                        ? "Off. Edit it to choose a ticket."
                        : state === "later"
                          ? `Starts ${T.showTime(p.from)}`
                          : state === "ended"
                            ? "Ended"
                            : `${live ? "On now" : "On once published"}${until}`
                    }
                    facts={[
                      promoTitle(p.kind),
                      !none && (p.all ? "All tickets" : p.to.map(nameOf).join(", ")),
                      p.limit.trim() && `First ${p.limit} tickets`,
                    ]}
                    big={big}
                    small={small}
                    onEdit={() => setPanel({ is: "promo", x: p })}
                    onRemove={() => without("promos", p.id, p.name)}
                  />
                );
              })}
            </Paged>
          )}
          <h2 id="promotions" className={styles.more}>
            {s.promos.length ? "Add another" : "Choose a promotion"}
          </h2>
          {!s.tickets.length && <p className={ui.note}>Add a ticket first, then come back to discount it.</p>}
          <div className={styles.picks} data-two="">
            {PROMOS.map((p) => (
              <PickTicket
                key={p.kind}
                icon={p.kind}
                title={p.title}
                text={p.text}
                disabled={!s.tickets.length}
                onClick={() => setPanel({ is: "promo", x: T.newPromo(p.kind) })}
              />
            ))}
          </div>
        </>
      )}

      {tab === "holds" &&
        (s.holds.length ? (
          <ul className={styles.stubs}>
            {s.holds.map((h) => (
              <Stub
                key={h.id}
                name={h.name}
                line={nameOf(h.ticket)}
                facts={["Off sale until you release them"]}
                big={h.count}
                small="held back"
                remove="Release"
                onEdit={() => setPanel({ is: "hold", x: h })}
                onRemove={() => without("holds", h.id, h.name)}
              />
            ))}
          </ul>
        ) : (
          <Blank
            icon="hold"
            title="Keep some tickets back"
            text={
              s.tickets.length
                ? "Hold tickets for press, family or sponsors. Release them whenever you like."
                : "Add a ticket first, then hold some of them for press, family or sponsors."
            }
            button={add[tab]![0]}
            disabled={!s.tickets.length}
            onClick={add[tab]![1]}
          />
        ))}

      {tab === "settings" && <TicketSettings s={s} start={dates > 1 ? "" : start} each={dates > 1} onChange={onChange} />}

      <div className={ui.foot}>
        <p>
          {missing.length ? (
            <>
              <strong>{missing.length === 1 ? "1 thing" : `${missing.length} things`} to do here</strong>
              {missing.join(" ")}
            </>
          ) : (
            <>
              <strong>
                {s.tickets.length} {s.tickets.length === 1 ? "ticket" : "tickets"}, up to {T.capacity(s).toLocaleString("en-IN")} people
                {dates > 1 && " on each date"}
              </strong>
              Saved as you go.
            </>
          )}
        </p>
        <button type="button" className="btn solid sm" disabled={!s.tickets.length} onClick={onNext}>
          Continue to publish
        </button>
      </div>

      {panel && <Side panel={panel} s={s} start={start} tax={tax} onSave={save} onClose={() => setPanel(null)} />}
    </div>
  );
}
