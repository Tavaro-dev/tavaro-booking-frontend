import { useState, type FormEvent } from "react";
import { priceCart, saleState } from "@tavaro/core/offer";
import { ticketsLeft, type EventInfo, type Slot, type TicketType } from "@tavaro/core/rules";
import { formatDate, formatInr, formatTime, formatWhen } from "@tavaro/ui/format";
import { QtyStepper } from "./shared";
import styles from "./ticket-booking.module.css";

function ChoiceTabs({ options, active, onChange }: { options: { id: string; label: string; soldOut: boolean }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div className={styles.tabs}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === active} disabled={o.soldOut} onClick={() => onChange(o.id)}>
          {o.label}
          {o.soldOut && ", sold out"}
        </button>
      ))}
    </div>
  );
}

export function SelectTicketsStep({
  event,
  types,
  now,
  code,
  onCode,
  slot,
  onSlot,
  counts,
  max,
  setCount,
  total,
  onNext,
}: {
  event: EventInfo;
  types: TicketType[]; // with those a code has shown
  now: string;
  code: string;
  onCode: (code: string) => Promise<string>; // returns what is wrong
  slot: Slot;
  onSlot: (id: string) => void;
  counts: Record<string, number>;
  max: (id: string) => number;
  setCount: (id: string, count: number) => void;
  total: number;
  onNext: () => void;
}) {
  const days = new Map<string, Slot[]>();
  for (const s of event.slots) days.set(formatDate(s.startsAt), [...(days.get(formatDate(s.startsAt)) ?? []), s]);
  const day = formatDate(slot.startsAt);
  const soldOut = (s: Slot) => s.left === 0;
  const { settings } = event;
  const picked = Object.values(counts).some((n) => n > 0);
  const allEnded = types.length > 0 && types.every((t) => saleState(t.rules, now) === "ended");
  const moment = (at: string) => formatWhen(`${at}:00+05:30`);

  return (
    <div>
      <h1 className={`display-2 ${styles.title}`}>Choose your tickets</h1>

      {event.slots.length === 1 ? (
        <p className={styles.when}>{day}, {formatTime(slot.startsAt)}, at {event.venue}</p> // nothing to choose
      ) : (
        <>
          <p className="order-summary-label">Date</p>
          <ChoiceTabs
            options={[...days].map(([label, slots]) => ({ id: label, label, soldOut: slots.every(soldOut) }))}
            active={day}
            onChange={(d) => onSlot((days.get(d)!.find((s) => !soldOut(s)) ?? days.get(d)![0]).id)}
          />
          <p className="order-summary-label">Time</p>
          <ChoiceTabs options={days.get(day)!.map((s) => ({ id: s.id, label: formatTime(s.startsAt), soldOut: soldOut(s) }))} active={slot.id} onChange={onSlot} />
        </>
      )}

      {allEnded && <p className="order-summary-muted">{settings.endedNote || "Ticket sales have ended."}</p>}
      {types.map((type) => {
        const count = counts[type.id] ?? 0;
        const most = max(type.id);
        const state = saleState(type.rules, now);
        const one = priceCart([{ ...type, count: 1 }], [], settings, code, now);
        const best = one.lines[0];
        const gst = settings.gstMode === "include" ? 0 : one.gst;
        const free = ticketsLeft(type, types, slot);
        const facts = [
          type.rules.section, type.admits > 1 && `Lets in ${type.admits} people`, type.rules.min > 1 && `At least ${type.rules.min} in a booking`,
          state === "later" && `On sale from ${moment(type.rules.from)}`, state === "live" && type.rules.showEnd && type.rules.to && `On sale until ${moment(type.rules.to)}`,
          settings.showLeft && state === "live" && free > 0 && `${free} left`,
        ].filter(Boolean).join(". ");
        return (
          <div className={styles.row} data-picked={count > 0 || undefined} key={type.id}>
            <div className={styles.what}>
              <h2>{type.name}</h2>
              {type.description && <p>{type.description}</p>}
              {facts && <p>{facts}</p>}
            </div>
            <div className={styles.side}>
              <p className={styles.price}>
                {type.rules.donation ? (type.price ? `From ${formatInr(type.price)}` : "Pay what you like") : type.price === 0 ? "Free" : best.discount > 0 ? <><s>{formatInr(type.price)}</s> {formatInr(type.price - best.discount)}</> : formatInr(type.price)}
                {gst > 0 ? " + GST" : ""}
              </p>
            {count > 0 ? (
              <QtyStepper name={type.name} count={count} max={most} onChange={(n) => setCount(type.id, n < type.rules.min ? 0 : n)} />
            ) : (
              <button type="button" className="btn sm" disabled={most === 0 || state !== "live"} onClick={() => setCount(type.id, type.rules.min)}>
                {state === "later" ? "Not yet" : state === "ended" ? "Ended" : most === 0 ? "Unavailable" : "Add"}
              </button>
            )}
            </div>
          </div>
        );
      })}

      <div className={styles.more}>
        {event.codes && <CodeBox code={code} onCode={onCode} />}
        <details>
          <summary>About this event</summary>
          {event.about.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
          {(settings.kind || settings.tags.length > 0) && <p>{[settings.kind, ...settings.tags].filter(Boolean).join(", ")}</p>}
        </details>
      </div>

      <div className={`step-actions ${styles.bar}`}>
        <button type="button" className="btn solid" disabled={!picked} onClick={onNext}>
          {!picked ? "Select a ticket" : <>{settings.button === "Reserve a spot" ? "Reserve" : "Add to cart"} <span className={styles.sum}>{total ? formatInr(total) : "Free"}</span></>}
        </button>
      </div>
    </div>
  );
}

function CodeBox({ code, onCode }: { code: string; onCode: (code: string) => Promise<string> }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const use = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const typed = String(new FormData(e.currentTarget).get("code")).trim();
    setBusy(true);
    setError(await onCode(typed));
    setBusy(false);
  };
  if (code) return <p className={styles.code} role="status">Code <strong>{code}</strong> is on. <button type="button" className="cart-remove" onClick={() => onCode("")}>Remove</button></p>;
  return (
    <details>
    <summary>Have a code?</summary>
    <form className={styles.code} onSubmit={use}>
      <div className="field"><input aria-label="Your code" id="promo-code" name="code" required maxLength={30} autoComplete="off" autoCapitalize="characters" aria-describedby="code-error" /></div>
      <button type="submit" className="btn sm" disabled={busy}>{busy ? "Checking..." : "Use code"}</button>
      <p id="code-error" role="alert">{error}</p>
    </form>
    </details>
  );
}
