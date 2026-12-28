import { saleState, type Chosen, type Settings, type Sums } from "@tavaro/core/offer";
import type { Slot, TicketType } from "@tavaro/core/rules";
import { formatDays, formatInr, formatTime } from "@tavaro/ui/format";
import { Amount } from "./Amount";
import { atVenue, QtyStepper } from "./shared";
import styles from "./ticket-booking.module.css";

export type CartLine = TicketType & { count: number; amount?: number };

export function CartStep({ lines, sums, slot, venue, duration, settings, now, chosen, choose, max, setCount, setAmount, onBack, onNext }: {
  lines: CartLine[];
  sums: Sums;
  slot: Slot;
  venue: string;
  duration: string | null;
  settings: Settings;
  now: string;
  chosen: Chosen[];
  choose: (id: string, count: number, amount?: number) => void;
  max: (id: string) => number;
  setCount: (id: string, count: number) => void;
  setAmount: (id: string, amount: number) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const keys = lines.map((l) => l.rules.key);
  const addons = settings.addons.filter((a) => saleState(a, now) === "live" && (!a.needs || keys.includes(a.needs)));
  const donations = settings.donations.filter((d) => saleState(d, now) === "live");
  const picked = (id: string) => chosen.find((c) => c.id === id);
  return (
    <div>
      <h1 className={`display-2 ${styles.title}`}>Review your cart</h1>
      <p className={styles.when}>{lines.length ? `${formatDays(slot.startsAt, duration)}, ${formatTime(slot.startsAt)}${atVenue(venue)}` : "Your cart is empty."}</p>

      {lines.map((line, i) => (
        <div className={styles.row} key={line.id}>
          <div className={styles.what}>
            <h2>{line.name}</h2>
            {sums.lines[i].price > 0 && <p>{formatInr(sums.lines[i].price)} each{sums.lines[i].discount > 0 && `, ${formatInr(sums.lines[i].discount)} off${sums.lines[i].covers < line.count ? ` (${sums.lines[i].covers} of ${line.count} tickets)` : ""}`}</p>}
            {line.rules.donation && <Amount label="Amount for each ticket, ₹" min={line.price} value={sums.lines[i].price} onChange={(n) => setAmount(line.id, n)} />}
            <button type="button" className="cart-remove" aria-label={`Remove ${line.name}`} onClick={() => setCount(line.id, 0)}>
              Remove
            </button>
          </div>
          <div className={styles.side}>
            <QtyStepper name={line.name} count={line.count} max={max(line.id)} onChange={(n) => setCount(line.id, n)} />
            <p className={styles.price}>{sums.lines[i].price > 0 ? formatInr(line.count * sums.lines[i].price - sums.lines[i].discount) : "Free"}</p>
          </div>
        </div>
      ))}

      {lines.length > 0 && addons.length > 0 && <p className="order-summary-label">Add to your visit</p>}
      {lines.length > 0 && addons.map((a) => {
        const count = picked(a.id)?.count ?? 0;
        const left = Math.min(a.max, a.quantity - (slot.extras[a.id] ?? 0));
        return (
          <div className={styles.row} data-picked={count > 0 || undefined} key={a.id}>
            <div className={styles.what}>
              <h2>{a.name}</h2>
              {a.description && <p>{a.description}</p>}
            </div>
            <div className={styles.side}>
            <p className={styles.price}>{a.price ? formatInr(a.price) : "Free"}</p>
            {count > 0 ? <QtyStepper name={a.name} count={count} max={left} onChange={(n) => choose(a.id, n < a.min ? 0 : n)} />
            : <button type="button" className="btn sm" aria-label={left < a.min ? undefined : `Add ${a.name}`} disabled={left < a.min} onClick={() => choose(a.id, a.min)}>{left < a.min ? "Sold out" : "Add"}</button>}
            </div>
          </div>
        );
      })}

      {lines.length > 0 && donations.length > 0 && <p className="order-summary-label">Give a donation</p>}
      {lines.length > 0 && donations.map((d) => {
        const mine = picked(d.id);
        return (
          <div className={styles.row} data-picked={!!mine || undefined} key={d.id}>
            <div className={styles.what}>
              <h2>{d.name}</h2>
              {d.description && <p>{d.description}</p>}
              {mine && !d.fixed && <Amount label="Your amount, ₹" min={100} value={mine.amount ?? d.amount} onChange={(n) => choose(d.id, 1, n)} />}
            </div>
            <div className={styles.side}>
              <p className={styles.price}>{formatInr(mine?.amount ?? d.amount)}</p>
              <button type="button" className={mine ? "cart-remove" : "btn sm"} aria-label={`${mine ? "Remove" : "Add"} ${d.name}`} onClick={() => choose(d.id, mine ? 0 : 1, d.amount)}>{mine ? "Remove" : "Add"}</button>
            </div>
          </div>
        );
      })}

      <div className={`step-actions ${styles.bar}`}>
        <button type="button" className={lines.length ? "btn" : "btn solid"} onClick={onBack}>
          {lines.length ? "Back" : "Choose tickets"}
        </button>
        {lines.length > 0 && (
          <button type="button" className="btn solid" onClick={onNext}>
            Continue to details
          </button>
        )}
      </div>
    </div>
  );
}
