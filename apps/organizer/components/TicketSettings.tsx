import * as T from "@/lib/tickets";
import { Part, Radios, Switch } from "./fields";
import ui from "./ui.module.css";
import boxes from "./fields.module.css";

/** The settings tab: what guests see around the tickets, and when QR codes go out. */
export function TicketSettings({ s, start, each, onChange }: { s: T.Setup; start: string; each: boolean; onChange: (s: T.Setup) => void }) {
  const set = (part: Partial<T.Setup>) => onChange({ ...s, ...part });
  return (
    <>
      <Part id="shown" title="On the event page" text="What guests see around your tickets.">
        <Switch label="Show how many tickets are left" on={s.showLeft} set={(showLeft) => set({ showLeft })} />
        <Radios
          label="Booking button"
          value={s.button}
          set={(button) => set({ button })}
          options={[
            ["Book tickets", "Book tickets", "For events people buy tickets to"],
            ["Reserve a spot", "Reserve a spot", "For free events and registrations"],
          ]}
        />
        <label className={boxes.field}>
          Message after sales end
          <textarea
            rows={3}
            maxLength={300}
            value={s.endedNote}
            onChange={(e) => set({ endedNote: e.target.value })}
            placeholder="Bookings are closed. See our other events."
          />
        </label>
      </Part>
      <Part id="resale" title="Stop resale" text="Tickets are harder to resell when the QR code arrives close to the event.">
        <p className={ui.callout}>Only &ldquo;Right after booking&rdquo; works for now. With the other two, guests still get their QR codes straight away.</p>
        <Radios
          label="Send the QR code"
          value={s.qr}
          set={(qr) => set({ qr })}
          options={[
            ["now", "Right after booking", "The usual choice"],
            [
              "48",
              "48 hours before the event",
              start
                ? T.showTime(T.hoursBefore(start, 48))
                : each
                  ? "Counted from the date each guest booked"
                  : "Set the event date to see when",
            ],
            [
              "24",
              "24 hours before the event",
              start
                ? T.showTime(T.hoursBefore(start, 24))
                : each
                  ? "Counted from the date each guest booked"
                  : "Set the event date to see when",
            ],
          ]}
        />
      </Part>
    </>
  );
}
