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

export const refundText = (days: number | null | undefined, startsAt: string) => {
  if (days === undefined) return "";
  if (days === null) return "Tickets can't be refunded.";
  return `You can ask for a refund until ${formatWhen(new Date(Date.parse(startsAt) - days * 86_400_000).toISOString())}.`;
};

/** What was taken off and added on, and the terms. */
export type Extra = { extras?: Line[]; discount?: number; fee?: number; gst?: number; organizer?: string; duration?: string | null; refunds?: string; gstin?: string };
type Summary = Extra & { title: string; startsAt: string; venue: string; imageSrc: string; imageAlt: string; items: Line[]; total: number };

/** Side panel while booking; with `bookedBy` it becomes the receipt. */
export function TicketSummary({ title, startsAt, venue, imageSrc, imageAlt, items, total, bookedBy, extras = [], discount = 0, fee = 0, gst = 0, organizer, duration, refunds, gstin }: Summary & { bookedBy?: string }) {
  const receipt = bookedBy !== undefined;
  return (
    <aside className={receipt ? `order-summary ${styles["ticket-receipt"]}` : "order-summary"}>
      {!receipt && <EventPhoto src={imageSrc} alt={imageAlt} />}
      <h2 className={`display-3 ${styles["order-summary-title"]}`}>{title}</h2>
      <p className={`order-summary-muted ${styles["order-summary-when"]}`}>{formatWhen(startsAt)}</p>
      <p className="order-summary-muted">{venue}</p>
      {duration && <p className="order-summary-muted">{duration}</p>}
      {organizer && <p className="order-summary-muted">Organized by {organizer}</p>}

      <p className="order-summary-label">{receipt ? "Your Tickets" : "Tickets"}</p>
      {items.length === 0 ? (
        <p className="order-summary-muted">No tickets selected yet.</p>
      ) : (
        <ul className="order-summary-items">
          {[...items, ...extras].map((line, i) => (
            <li key={i}>
              <span>
                {line.name} ({line.count})
              </span>
              <span>{formatInr(line.count * line.price)}</span>
            </li>
          ))}
        </ul>
      )}
      {discount > 0 && <div className="order-summary-row"><span>Discount</span><span>−{formatInr(discount)}</span></div>}
      {gst > 0 && <div className="order-summary-row"><span>GST</span><span>{formatInr(gst)}</span></div>}
      {fee > 0 && <div className="order-summary-row"><span>Payment fee</span><span>{formatInr(fee)}</span></div>}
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
      {gstin && <p className={`order-summary-muted ${styles.terms}`}>{gst > 0 ? "GST is shown separately from the ticket price." : "Prices include GST where it applies."} GSTIN {gstin}</p>}
      {refunds && total > 0 && <p className={`order-summary-muted ${styles.terms}`}>{refunds}</p>}
    </aside>
  );
}
