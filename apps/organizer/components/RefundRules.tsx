import type * as P from "@/lib/publish";
import * as T from "@/lib/tickets";
import { Field, Radios } from "./fields";
import ui from "./ui.module.css";

/** The refund choices, for one event or for every new one. `by` is the last moment to ask, once there is a date. */
export function RefundRules({ p, set, by = "" }: { p: Pick<P.Publishing, "refunds" | "refundDays">; set: (part: Partial<Pick<P.Publishing, "refunds" | "refundDays">>) => void; by?: string }) {
  return (
    <>
      <Radios label="Refund policy" value={p.refunds} set={(refunds) => set({ refunds })} options={[["yes", "Allow refunds", "Guests book with more confidence"], ["no", "No refunds", "You still owe refunds if you cancel the event"]]} />
      {p.refunds === "yes" && (
        <>
          <div>
            <Field label="Days before the event" number value={p.refundDays} set={(refundDays) => set({ refundDays })} hint={by ? `Guests can ask until ${T.showTime(by)}.` : "Guests can ask until this many days before the date they booked."} />
            <div className={ui.pills}>{["1", "7", "30"].map((n) => <button key={n} type="button" className={ui.pill} data-on={p.refundDays === n ? "" : undefined} onClick={() => set({ refundDays: n })}>{n === "1" ? "1 day" : `${n} days`}</button>)}</div>
          </div>
          <p className={ui.note}>Guests ask on their booking page. Each request shows up under Bookings, where you send the refund or decline it.</p>
        </>
      )}
    </>
  );
}
