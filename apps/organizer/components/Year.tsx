import { along, yearOf, type Person } from "@/lib/customers";
import { dateParts } from "@/lib/events";
import { holds, peopleOf } from "@/lib/guests";
import styles from "./customers.module.css";

/** The months over a column of `Year` lines. */
export const Months = ({ now }: { now: string }) => (
  <div className={styles.months} aria-hidden="true">{yearOf(now).map((m) => { const name = dateParts(`${m}-01T00:00`).month; return <span key={m}>{name[0]}<i>{name.slice(1, 3)}</i></span>; })}</div>
);

/** Every booking in the past year as a dot, larger when they brought more people. */
export function Year({ list, now }: { list: Person["list"]; now: string }) {
  const months = yearOf(now);
  return (
    <div className={styles.year} aria-hidden="true">
      {list.map((e) => {
        const x = along(e.at, months);
        if (x === null) return null;
        const size = Math.min(30, 7 * Math.sqrt(peopleOf(e))); // the area grows with the people
        return <i key={e.code} data-off={holds(e) ? undefined : ""} title={`${dateParts(e.at).day} ${dateParts(e.at).month}: ${e.event}, ${peopleOf(e)} ${peopleOf(e) === 1 ? "person" : "people"}`} style={{ left: `${x * 100}%`, width: size, height: size }} />;
      })}
    </div>
  );
}
