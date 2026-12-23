import Link from "next/link";
import { notFound } from "next/navigation";
import { listGateSlots } from "@tavaro/core/gate";
import { formatWhen } from "@tavaro/ui/format";
import gate from "@/components/gate.module.css";
import { Gate } from "@/components/Gate";
import { Count } from "@/components/Scanner";
import { requireStaff } from "@/lib/session";

export default async function ScanPage(props: PageProps<"/scan/[id]">) {
  await requireStaff();
  const [slot] = await listGateSlots((await props.params).id);
  if (!slot) notFound();
  return (
    <div className={gate.gate}>
      <Link href="/" className="text-link">← Dates</Link>
      <div className={gate.head}>
        <div>
          <h1 className="display-3">{slot.title}</h1>
          <p>{formatWhen(slot.startsAt.toISOString())}</p>
        </div>
        <Count slotId={slot.id} arrived={slot.arrived} sold={slot.sold} listArrived={slot.listArrived} listed={slot.listed} />
      </div>
      {!slot.today && <p role="note" className={gate.note}>This date isn&apos;t today. Tickets you scan will be used up.</p>}
      <Gate slotId={slot.id} />
    </div>
  );
}
