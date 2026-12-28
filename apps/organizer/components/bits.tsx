import type { Booking, EventSummary } from "@tavaro/core/organizer";
import styles from "@tavaro/ui/admin.module.css";

const LABELS: Record<EventSummary["status"] | Booking["status"] | "refunding" | "unpaid" | "late" | "asked" | "scheduled", [string, string]> = {
  draft: ["Draft", ""],
  published: ["On sale", "good"],
  scheduled: ["Scheduled", ""],
  cancelled: ["Cancelled", "bad"],
  unfinished: ["Didn't pay", ""],
  paid: ["Paid", "good"],
  refund_due: ["Refund due", "bad"],
  asked: ["Asked for a refund", "wait"],
  refunding: ["Refund on its way", "wait"],
  refunded: ["Refunded", ""],
  unpaid: ["Waiting", ""],
  late: ["Time ran out", ""],
};

export function Status({ of }: { of: keyof typeof LABELS }) {
  const [label, tone] = LABELS[of];
  return <span className={styles.tag} data-tone={tone}>{label}</span>;
}
