import * as T from "@/lib/tickets";
import { Part } from "./fields";
import { Actions } from "./TicketCards";
import type { Panel } from "./TicketSide";
import ui from "./ui.module.css";
import styles from "./tickets.module.css";

/** How many people fit, in the whole event and in each section. `dates`: how many times it repeats. */
export function TicketPlaces({ s, dates, onEdit, onRemove }: { s: T.Setup; dates: number; onEdit: (panel: Panel) => void; onRemove: (next: T.Setup, name: string) => void }) {
  const people = T.places(s);
  return (
    <Part id="places" title="Places" text={`How many people can come in${dates > 1 ? ` on each of your ${dates} dates` : ""}.`}>
      <div className={styles.room}>
        <p>
          <strong>{T.capacity(s).toLocaleString("en-IN")} people</strong>
          {!s.capacity.trim()
            ? "The same as your tickets let in."
            : Number(s.capacity) < people
              ? `Your tickets could let in ${people.toLocaleString("en-IN")}, so the event sells out before they do.`
              : "Sales stop at this number."}
        </p>
        <button
          type="button"
          className={ui.link}
          onClick={() => onEdit({ is: "capacity", x: { capacity: s.capacity, capacityAlert: s.capacityAlert } })}
        >
          Change the limit
        </button>
      </div>
      <div className={`${ui.adder} ${styles.sections}`}>
        <h3>Sections</h3>
        {!s.sections.length && (
          <p className={ui.note} style={{ marginTop: 6 }}>
            For tickets that share the same places, such as a floor or a balcony.
          </p>
        )}
        {s.sections.length > 0 && (
          <ul>
            {s.sections.map((x) => {
              const own = s.tickets.filter((t) => t.section === x.id);
              const could = own.reduce((n, t) => n + Number(t.quantity) * Number(t.admits), 0);
              return (
                <li key={x.id}>
                  <span>
                    <strong>
                      {x.name}, {Number(x.capacity).toLocaleString("en-IN")} places
                    </strong>
                    {!own.length
                      ? "No ticket uses it yet. Edit a ticket to choose it."
                      : `For ${own.map((t) => t.name).join(", ")}.${could > Number(x.capacity) ? ` They could let in ${could.toLocaleString("en-IN")}, so sales stop when the places are full.` : ""}`}
                  </span>
                  <Actions
                    name={x.name}
                    onEdit={() => onEdit({ is: "section", x })}
                    onRemove={() => onRemove(T.removeSection(s, x.id), x.name)}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <button
          type="button"
          className="btn outline sm"
          style={{ marginTop: 16 }}
          onClick={() => onEdit({ is: "section", x: T.newSection() })}
        >
          Add a section
        </button>
      </div>
    </Part>
  );
}
