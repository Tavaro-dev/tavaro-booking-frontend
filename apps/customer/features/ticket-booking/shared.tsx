import { EventPhoto } from "@/components/EventPhoto";
import { formatDays, formatInr, formatTime, formatWhen } from "@tavaro/ui/format";
import styles from "./ticket-booking.module.css";

export const STEPS = ["Tickets", "Cart", "Details", "Payment", "Done"] as const;

/** ", at Lake Hall", or that the place is still to come. */
export const atVenue = (venue: string) => (venue === "Online" ? ", online" : venue === "To be announced" ? ", place to be announced" : `, at ${venue}`);

export type Line = { name: string; price: number; count: number };

export function QtyStepper({ name, count, max, onChange }: { name: string; count: number; max: number; onChange: (count: number) => void }) {
  return (
    <span className={`cart-stepper ${styles.qty}`}>
      <button type="button" onClick={() => onChange(count - 1)} aria-label={`Remove one ${name}`}>
        −
      </button>
      <span aria-live="polite">{count}</span>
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
export type Extra = { extras?: Line[]; discount?: number; fee?: number; gst?: number; organizer?: string; duration?: string | null; refunds?: string; gstin?: string; gstMode?: "add" | "include" };
type Summary = Extra & { title: string; startsAt: string; venue: string; imageSrc: string; imageAlt: string; items: Line[]; total: number };

/** What is paid for, line by line, down to the total. */
function Sums({ items, extras = [], discount = 0, fee = 0, gst = 0, total, label }: Pick<Summary, "items" | "extras" | "discount" | "fee" | "gst" | "total"> & { label: string }) {
  const rows: [string, string][] = [...items, ...extras].map((l) => [`${l.name} (${l.count})`, formatInr(l.count * l.price)]);
  if (!items.length) rows.push(["No tickets yet", formatInr(0)]);
  if (discount > 0) rows.push(["Discount", `−${formatInr(discount)}`]);
  if (gst > 0) rows.push(["GST", formatInr(gst)]);
  if (fee > 0) rows.push(["Payment fee", formatInr(fee)]);
  return (
    <dl className={styles.sums}>
      {rows.map(([name, amount], i) => <div key={i}><dt>{name}</dt><dd>{amount}</dd></div>)}
      <div><dt>{label}</dt><dd>{formatInr(total)}</dd></div>
    </dl>
  );
}

const Terms = ({ gstin, gstMode, gst = 0, refunds, total, items }: Summary) => (
  <>
    {gstin && <p className={styles.terms}>{gst > 0 || gstMode === "add" ? "GST is added to the prices where it applies." : "Prices include GST where it applies."} GSTIN {gstin}</p>}
    {refunds && (total > 0 || !items.length) && <p className={styles.terms}>{refunds}</p>}
  </>
);

/** Beside each step: the guest's own ticket, filling in as they book. */
export function TicketSummary(props: Summary) {
  const { title, startsAt, venue, imageSrc, imageAlt, organizer, duration } = props;
  return (
    <aside className={styles.pass} aria-label="Your booking">
      <EventPhoto src={imageSrc} alt={imageAlt} />
      <div className={styles.passFace}>
        <h2>{title}</h2>
        <p>{formatDays(startsAt, duration)}, {formatTime(startsAt)}</p>
        <p>{venue}</p>
        {duration && <p>{duration}</p>}
        {organizer && <p>Organized by {organizer}</p>}
      </div>
      <div className={styles.passStub}>
        <Sums {...props} label="Total" />
        <Terms {...props} />
      </div>
    </aside>
  );
}

/** On the finished booking, on screen and in the PDF. */
export function Receipt({ code, bookedBy, ...props }: Summary & { code: string; bookedBy: string }) {
  return (
    <section className={styles.receipt}>
      <h2>Receipt</h2>
      <p>{props.title}, {formatDays(props.startsAt, props.duration)}</p>
      <p>Booking {code}, booked by {bookedBy}</p>
      {props.organizer && <p>Organized by {props.organizer}</p>}
      <Sums {...props} label="Paid" />
      <Terms {...props} />
    </section>
  );
}
