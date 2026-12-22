import type { EventInfo, Slot } from "@tavaro/core/rules";
import { formatDate, formatInr, formatTime } from "@tavaro/ui/format";
import { QtyStepper } from "./shared";
import styles from "./ticket-booking.module.css";

function ChoiceTabs({ options, active, onChange }: { options: { id: string; label: string; soldOut: boolean }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div className={`${styles["events-tabs"]} ${styles["ticket-tabs"]}`}>
      {options.map((o) => (
        <button key={o.id} type="button" className={`${styles["events-tab"]}${o.id === active ? " active" : ""}`} aria-pressed={o.id === active} disabled={o.soldOut} onClick={() => onChange(o.id)}>
          {o.label}
          {o.soldOut && " · Sold out"}
        </button>
      ))}
    </div>
  );
}

export function SelectTicketsStep({
  event,
  slot,
  onSlot,
  counts,
  max,
  setCount,
  total,
  onNext,
}: {
  event: EventInfo;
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

  return (
    <div>
      <p className="eyebrow">Step 1</p>
      <h1 className="display-2 step-title">Select your tickets</h1>

      <p className="order-summary-label first">Select Date</p>
      <ChoiceTabs
        options={[...days].map(([label, slots]) => ({ id: label, label, soldOut: slots.every(soldOut) }))}
        active={day}
        onChange={(d) => onSlot((days.get(d)!.find((s) => !soldOut(s)) ?? days.get(d)![0]).id)}
      />

      <p className="order-summary-label">Select Time</p>
      <ChoiceTabs options={days.get(day)!.map((s) => ({ id: s.id, label: formatTime(s.startsAt), soldOut: soldOut(s) }))} active={slot.id} onChange={onSlot} />

      <p className="order-summary-label">Choose Tickets</p>
      {event.ticketTypes.map((type) => {
        const count = counts[type.id] ?? 0;
        const most = max(type.id);
        return (
          <div className="enhance-item" key={type.id}>
            <div>
              <p className="enhance-item-name">{type.name}</p>
              <p className="enhance-item-desc">{type.description}</p>
              <p className="enhance-item-price">{formatInr(type.price)}</p>
            </div>
            {count > 0 ? (
              <QtyStepper name={type.name} count={count} max={most} onChange={(n) => setCount(type.id, n)} />
            ) : (
              <button type="button" className="btn sm" disabled={most === 0} onClick={() => setCount(type.id, 1)}>
                {most === 0 ? "Unavailable" : "+ Add"}
              </button>
            )}
          </div>
        );
      })}

      <div className="step-actions">
        <button type="button" className="btn solid" disabled={total === 0} onClick={onNext}>
          {total === 0 ? "Select a Ticket" : `Add to Cart · ${formatInr(total)}`}
        </button>
      </div>
    </div>
  );
}
