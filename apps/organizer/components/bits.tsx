import type { Booking, EventSummary } from "@tavaro/core/organizer";
import styles from "@tavaro/ui/admin.module.css";

const LABELS: Record<EventSummary["status"] | Booking["status"], [string, string]> = {
  draft: ["Draft", ""],
  published: ["On sale", "good"],
  cancelled: ["Cancelled", "bad"],
  paid: ["Paid", "good"],
  refund_due: ["Refund due", "bad"],
  refunded: ["Refunded", ""],
};

export function Status({ of }: { of: keyof typeof LABELS }) {
  const [label, tone] = LABELS[of];
  return <span className={styles.tag} data-tone={tone}>{label}</span>;
}

export function Stats({ items }: { items: [string, string | number][] }) {
  return (
    <div className={styles.stats}>
      {items.map(([label, value]) => (
        <div className={styles.stat} key={label}>
          <span className={styles.label}>{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
