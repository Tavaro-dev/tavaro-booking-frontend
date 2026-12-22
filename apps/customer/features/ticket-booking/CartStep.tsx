import type { TicketType } from "@tavaro/core/rules";
import { formatInr, formatWhen } from "@tavaro/ui/format";
import { QtyStepper } from "./shared";
import styles from "./ticket-booking.module.css";

export function CartStep({
  lines,
  startsAt,
  venue,
  max,
  setCount,
  onBack,
  onNext,
}: {
  lines: (TicketType & { count: number })[];
  startsAt: string;
  venue: string;
  max: (id: string) => number;
  setCount: (id: string, count: number) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  return (
    <div>
      <p className="eyebrow">Step 2</p>
      <h1 className="display-2 step-title">Review your cart</h1>
      <p className="lede step-lede">{lines.length ? `${formatWhen(startsAt)} · ${venue}` : "Your cart is empty. Go back and choose your tickets."}</p>

      {lines.map((line) => (
        <div className="enhance-item" key={line.id}>
          <div>
            <p className="enhance-item-name">{line.name}</p>
            <p className="enhance-item-desc">{formatInr(line.price)} each</p>
            <p className="enhance-item-price">{formatInr(line.count * line.price)}</p>
          </div>
          <div className={styles["ticket-line-controls"]}>
            <QtyStepper name={line.name} count={line.count} max={max(line.id)} onChange={(n) => setCount(line.id, n)} />
            <button type="button" className="cart-remove" onClick={() => setCount(line.id, 0)}>
              Remove
            </button>
          </div>
        </div>
      ))}

      <div className="step-actions">
        <button type="button" className="btn" onClick={onBack}>
          Back
        </button>
        {lines.length > 0 && (
          <button type="button" className="btn solid" onClick={onNext}>
            Continue to Checkout
          </button>
        )}
      </div>
    </div>
  );
}
