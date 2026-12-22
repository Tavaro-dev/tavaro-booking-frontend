import { room } from "@/lib/room";
import b from "./builder.module.css";
import ev from "./event.module.css";

/** Every place in the room, filled from the front row back. The colours come from a parent with `ev.house`. */
export function Room({ capacity, people, fresh, aside, asideName = "Kept aside", small }: { capacity: number; people: number; fresh: number; aside: number; asideName?: string; /** Only the picture, for one of several dates. */ small?: boolean }) {
  const before = Math.max(0, people - fresh);
  const { rows, r, each } = room(capacity, before, fresh, aside);
  const n = (x: number) => x.toLocaleString("en-IN");
  const key: [string, number, number][] = [["Booked earlier", before, 0], ["Last 7 days", fresh, 1], [asideName, aside, 2], ["Free", Math.max(0, capacity - people - aside), 3]];
  const shown = key.filter(([, count, s]) => count > 0 || s === 3);
  const stage = (
      <div className={ev.stage}>
        <svg viewBox="0 0 600 315" role="img" aria-label={`${n(people)} of ${n(capacity)} places booked. ${shown.map(([label, count]) => `${label}: ${n(count)}`).join(". ")}.`}>
          {rows.map((row, i) => <g key={i} style={{ animationDelay: `${i * 70}ms` }}>{row.map((x, j) => <circle key={j} cx={x.x} cy={x.y} r={r} data-s={x.s} />)}</g>)}
        </svg>
        <p aria-hidden="true"><strong>{n(people)}</strong>of {n(capacity)} booked</p>
      </div>
  );
  if (small) return stage;
  return (
    <div className={ev.room}>
      {stage}
      <ul className={ev.key} aria-hidden="true">{shown.map(([label, count, s]) => <li key={s}><i data-s={s} />{label} <strong>{n(count)}</strong></li>)}</ul>
      <p className={b.note}>{each === 1 ? "Each dot is one place." : `Each dot is about ${n(each)} places.`} They fill from the front and don&apos;t show who sits where.</p>
    </div>
  );
}
