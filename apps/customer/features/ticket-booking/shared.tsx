import { EventPhoto } from "@/components/EventPhoto";
import { formatInr, formatWhen } from "@tavaro/ui/format";
import styles from "./ticket-booking.module.css";

export const STEPS = ["Tickets", "Cart", "Details", "Payment", "Done"] as const;

export type Line = { name: string; price: number; count: number };

export function QtyStepper({ name, count, max, onChange }: { name: string; count: number; max: number; onChange: (count: number) => void }) {
  return (
    <span className="cart-stepper">
      <button type="button" onClick={() => onChange(count - 1)} aria-label={`Remove one ${name}`}>
        −
      </button>
      <span>{count}</span>
      <button type="button" onClick={() => onChange(count + 1)} disabled={count >= max} aria-label={`Add one ${name}`}>
        +
      </button>
    </span>
  );
}

type Summary = { title: string; startsAt: string; venue: string; imageSrc: string; imageAlt: string; items: Line[]; total: number };

/** Side panel while booking; with `bookedBy` it becomes the receipt. */
export function TicketSummary({ title, startsAt, venue, imageSrc, imageAlt, items, total, bookedBy }: Summary & { bookedBy?: string }) {
  const receipt = bookedBy !== undefined;
  return (
    <aside className={receipt ? `order-summary ${styles["ticket-receipt"]}` : "order-summary"}>
      {!receipt && <EventPhoto src={imageSrc} alt={imageAlt} />}
      <h2 className={`display-3 ${styles["order-summary-title"]}`}>{title}</h2>
      <p className={`order-summary-muted ${styles["order-summary-when"]}`}>{formatWhen(startsAt)}</p>
      <p className="order-summary-muted">{venue}</p>

      <p className="order-summary-label">{receipt ? "Your Tickets" : "Tickets"}</p>
      {items.length === 0 ? (
        <p className="order-summary-muted">No tickets selected yet.</p>
      ) : (
        <ul className="order-summary-items">
          {items.map((line) => (
            <li key={line.name}>
              <span>
                {line.name} ({line.count})
              </span>
              <span>{formatInr(line.count * line.price)}</span>
            </li>
          ))}
        </ul>
      )}
      {receipt && (
        <div className="order-summary-row">
          <span>Booked by</span>
          <span>{bookedBy}</span>
        </div>
      )}
      <div className="order-summary-total">
        <span>{receipt ? "Paid" : "Total"}</span>
        <span>{formatInr(total)}</span>
      </div>
    </aside>
  );
}
