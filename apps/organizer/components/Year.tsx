import { along, yearOf, type Person } from "@/lib/customers";
import { dateParts } from "@/lib/events";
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
        const x = along(e.paid, months);
        if (x === null) return null;
        const size = Math.min(30, 7 * Math.sqrt(e.people)); // the area grows with the people
        return <i key={e.id} data-off={e.status === "paid" ? undefined : ""} title={`${dateParts(e.paid).day} ${dateParts(e.paid).month}: ${e.event}, ${e.people} ${e.people === 1 ? "person" : "people"}`} style={{ left: `${x * 100}%`, width: size, height: size }} />;
      })}
    </div>
  );
}
