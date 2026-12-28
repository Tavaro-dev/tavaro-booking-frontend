import Link from "next/link";
import { listWaiting, type EventAdmin, type Waiting } from "@tavaro/core/organizer";
import { ActionForm } from "@tavaro/ui/ActionForm";
import { offerPlaceAction, leaveWaitlistAction } from "@/app/actions";
import { requireStaff } from "@/lib/session";
import { indiaAt, showTime } from "@/lib/tickets";
import { KeepFresh } from "./KeepFresh";
import { Paged } from "./Pages";
import ui from "./ui.module.css";
import styles from "./phone.module.css";

const at = (iso: string) => showTime(indiaAt(Date.parse(iso)));
const SAYS: Record<Waiting["state"], (x: Waiting) => string> = {
  waiting: (x) => `Waiting since ${at(x.joinedAt)}`,
  offered: (x) => `Offered${x.until ? ` until ${at(x.until)}` : ""}`,
  booked: () => "Booked",
  missed: () => "Offer ran out",
};

/** Everyone who asked for a sold-out ticket, in the order they joined. */
export async function WaitingList({ event, open }: { event: EventAdmin; open: boolean }) {
  const { waitlist } = event.settings;
  const [list, { blocked }] = await Promise.all([listWaiting(event.id), requireStaff()]);
  const edit = <Link className={list.length ? ui.link : "btn solid sm"} href={`/events/build?event=${event.id}&step=waitlist`}>{waitlist.open ? "Waitlist settings" : "Turn on the waitlist"}</Link>;
  return (
    <>
      <div className={ui.topbar}><h1 className="display-3">Waitlist</h1>{list.length > 0 && <div>{open && edit}{!blocked?.includes("export") && <a href={`/events/${event.id}/waitlist/export`} className="btn outline sm">Download</a>}</div>}</div>
      {!list.length ? (
        <section className={ui.blank}>
          <h2>{waitlist.open ? "Nobody is waiting" : "The waitlist is off"}</h2>
          <p>{waitlist.open ? "People can join once tickets sell out." : "Turn it on, and people can leave their name when tickets sell out. Then send the changes to guests."}</p>
          {open && edit}
        </section>
      ) : (
        <>
          <p className={ui.note}>{waitlist.auto ? "The next person gets an email with a payment link when a place opens up. You can also offer one yourself." : "Offer a place when one opens up. They get an email with a payment link."}</p>
          <Paged className={styles.waiting}>{list.map((x) => (
            <li key={x.id} data-off={x.state === "booked" ? "" : undefined}>
              <div><h3>{x.name}</h3><p><a href={`mailto:${x.email}`}>{x.email}</a>{x.phone && <>, <a href={`tel:${x.phone}`}>{x.phone}</a></>}</p></div>
              <div><strong>{x.count} {x.ticket}</strong><p>For {at(x.startsAt)}</p></div>
              <div>
                <p>{SAYS[x.state](x)}</p>
                {open && (x.state === "waiting" || x.state === "missed") && <div className={styles.acts}>
                  <ActionForm action={offerPlaceAction} id={x.id} submit={x.state === "missed" ? "Offer again" : "Offer a place"} plain confirm={`Offer ${x.name} a place?\nWe hold ${x.count === 1 ? "it" : "them"} and email a payment link to ${x.email}.`} />
                  <ActionForm action={leaveWaitlistAction} id={x.id} submit="Remove" plain danger confirm={`Take ${x.name} off the waitlist?\nThey lose their place in the line.`} />
                </div>}
              </div>
            </li>
          ))}</Paged>
        </>
      )}
      <KeepFresh />
    </>
  );
}
