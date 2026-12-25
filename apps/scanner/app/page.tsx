import Link from "next/link";
import { listGateSlots, type GateSlot } from "@tavaro/core/gate";
import { formatDate, formatTime } from "@tavaro/ui/format";
import pass from "@tavaro/ui/account.module.css";
import gate from "@/components/gate.module.css";
import { requireStaff } from "@/lib/session";

export const metadata = { title: "Dates | Tavaro Gate" };

/** Everyone expected on a date, whether they booked or are on a guest list. */
function People({ slot: s }: { slot: GateSlot }) {
  const all = s.sold + s.listed, here = s.arrived + s.listArrived;
  if (!all) return <p className={gate.people}>Nobody has booked yet</p>;
  return (
    <div className={gate.people}>
      <p><strong>{here}</strong> of {all} {all === 1 ? "person" : "people"} in</p>
      <span className={gate.bar} aria-hidden="true"><i style={{ width: `${Math.min(100, (here / all) * 100)}%` }} /></span>
      {s.listed > 0 && <small>{s.arrived} of {s.sold} with tickets, {s.listArrived} of {s.listed} on guest lists</small>}
    </div>
  );
}

/** Today's date, as a ticket. The time and the way in are on the stub. */
const Tonight = ({ slot }: { slot: GateSlot }) => (
  <Link href={`/scan/${slot.id}`} className={`${pass.pass} ${gate.tonight}`}>
    <div className={pass.holder}>
      <div>
        <h3>{slot.title}</h3>
        <p>{slot.venue}</p>
      </div>
      <People slot={slot} />
    </div>
    <div className={`${pass.stub} ${gate.stub}`}>
      <time dateTime={slot.startsAt.toISOString()}>{formatTime(slot.startsAt.toISOString())}</time>
      <span className="btn solid">Scan tickets</span>
    </div>
  </Link>
);

function Other({ slot }: { slot: GateSlot }) {
  const at = slot.startsAt.toISOString();
  const [weekday, day, month] = formatDate(at).split(/,? /);
  return (
    <li>
      <Link href={`/scan/${slot.id}`} className={gate.date}>
        <time dateTime={at}><strong>{Number(day)}</strong><span>{weekday}<br />{month}</span></time>
        <div>
          <h3>{slot.title}</h3>
          <p>{formatTime(at)}, {slot.venue}</p>
        </div>
        <People slot={slot} />
        <span className={gate.open}>Open</span>
      </Link>
    </li>
  );
}

export default async function DatesPage() {
  await requireStaff();
  const slots = await listGateSlots();
  const today = slots.filter((s) => s.today), others = slots.filter((s) => !s.today);
  return (
    <>
      <h1 className="display-3">Which date are you letting in?</h1>
      <section className={gate.dates}>
        <h2>Today</h2>
        {today.map((s) => <Tonight key={s.id} slot={s} />)}
        {!today.length && <p className={gate.none}>{others.length ? "Nothing is on today. You can still open another date below." : "Nothing is on today. Dates show here once an event is published."}</p>}
      </section>
      {others.length > 0 && (
        <section className={gate.dates}>
          <h2>Other dates</h2>
          <ul>{others.map((s) => <Other key={s.id} slot={s} />)}</ul>
        </section>
      )}
    </>
  );
}
