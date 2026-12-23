import Link from "next/link";
import { listGateSlots, type GateSlot } from "@tavaro/core/gate";
import { formatWhen } from "@tavaro/ui/format";
import styles from "@tavaro/ui/admin.module.css";
import gate from "@/components/gate.module.css";
import { requireStaff } from "@/lib/session";

function Dates({ title, slots }: { title: string; slots: GateSlot[] }) {
  return (
    <section className={styles.panel}>
      <h2 className="display-3">{title}</h2>
      {slots.length === 0 && <p className={styles.muted}>Nothing here.</p>}
      {slots.map((s) => (
        <Link key={s.id} href={`/scan/${s.id}`} className={gate.date}>
          <strong>{s.title}</strong>
          <span>{formatWhen(s.startsAt.toISOString())}</span>
          <span className={styles.muted}>{s.arrived} of {s.sold} arrived{s.listed > 0 && `, and ${s.listArrived} of ${s.listed} from guest lists`}</span>
        </Link>
      ))}
    </section>
  );
}

export default async function DatesPage() {
  await requireStaff();
  const slots = await listGateSlots();
  return (
    <>
      <h1 className="display-3">Which date are you letting in?</h1>
      <Dates title="Today" slots={slots.filter((s) => s.today)} />
      <Dates title="Other dates" slots={slots.filter((s) => !s.today)} />
    </>
  );
}
