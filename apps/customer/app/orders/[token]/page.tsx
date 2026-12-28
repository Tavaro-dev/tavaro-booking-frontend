import type { Metadata } from "next";
import { cache } from "react";
import { notFound, unstable_rethrow } from "next/navigation";
import QRCode from "qrcode";
import { getOrder } from "@tavaro/core/orders";
import { Notice, Page } from "@/components/Layout";
import { Stepper } from "@/components/Stepper";
import { KeepLooking, PaidNote, PaymentPanel, PrintButton } from "@/features/ticket-booking/PaymentPanel";
import { AfterBooking, RefundRequest } from "@/features/ticket-booking/AfterBooking";
import { Receipt, refundText, STEPS, TicketSummary } from "@/features/ticket-booking/shared";
import { formatDays, formatInr, formatTime } from "@tavaro/ui/format";
import { CONTACT, SITE_URL } from "@/lib/site";
import { TicketReel } from "@/features/ticket-booking/TicketReel";
import styles from "@/features/ticket-booking/ticket-booking.module.css";

export const metadata: Metadata = { title: "Your booking | Tavaro", robots: { index: false, follow: false } };

const load = cache(getOrder);

export default async function OrderPage(props: PageProps<"/orders/[token]">) {
  const { token } = await props.params;
  const order = await load(token).catch((e) => {
    unstable_rethrow(e);
    console.error(e);
    return null;
  });
  if (order === null) {
    return (
      <Page>
        <Notice title="We can't show your booking just now.">
          Your booking and any payment are safe. This page tries again by itself, so please don&apos;t pay twice. If it doesn&apos;t open in a few minutes, contact us on {CONTACT.phone} or {CONTACT.email}.<KeepLooking />
        </Notice>
      </Page>
    );
  }
  if (!order) notFound();
  const { event, after } = order;
  const summary = { title: event.title, startsAt: event.startsAt, duration: event.duration, venue: event.venue, imageSrc: event.imageSrc, imageAlt: event.imageAlt, items: order.items, total: order.total, extras: order.extras, discount: order.discount, fee: order.fee, gst: order.gst ?? 0, organizer: after.organizer, gstin: after.gstin, gstMode: after.gstMode, refunds: refundText(after.refundDays, event.startsAt) };
  const again = <a href={`/events/${event.id}`} className="btn solid">Book again</a>;

  if (order.status === "pending") {
    return (
      <Page>
        <Stepper steps={STEPS} current={4} />
        <div className="checkout-layout">
          <div className="checkout-main">
            <PaymentPanel
              token={token}
              code={order.code}
              eventId={event.id}
              title={event.title}
              total={order.total}
              holdExpiresAt={order.holdExpiresAt}
              buyer={order.buyer}
              razorpay={order.provider === "razorpay" && order.checkout?.key && order.providerOrderId ? { key: order.checkout.key, orderId: order.providerOrderId } : null}
            />
          </div>
          <TicketSummary {...summary} />
        </div>
      </Page>
    );
  }
  if (order.status === "refunded") {
    return (
      <Page>
        <Notice eyebrow={`Booking ${order.code}`} title="This booking was refunded." actions={!event.cancelled && again}>
          Your payment has been sent back. If it hasn&apos;t reached you, contact us on {CONTACT.phone} or {CONTACT.email}.
        </Notice>
      </Page>
    );
  }
  if (order.status === "refund_due") {
    return (
      <Page>
        <Notice eyebrow={`Booking ${order.code}`} title={event.cancelled ? `${event.title} was cancelled.` : "These tickets aren't valid."}>
          We&apos;re sorry. {!event.cancelled && !order.tickets.length && "Your payment arrived after the last tickets had gone. "}
          We owe you a full refund. If it doesn&apos;t arrive soon, contact us on {CONTACT.phone} or {CONTACT.email} with your booking reference.
        </Notice>
      </Page>
    );
  }
  if (order.status !== "paid") {
    return (
      <Page>
        <Notice eyebrow={`Booking ${order.code}`} title={order.status === "expired" ? "Your tickets were released." : "This booking was cancelled."} actions={again}>
          {order.status === "expired"
            ? <>We could only hold them for a short time. If you have just paid, keep this page open: when your payment reaches us, we book your tickets, or refund you if they have gone.<KeepLooking /></>
            : "You can choose your tickets again. If a payment still goes through for this booking, we refund it."}
        </Notice>
      </Page>
    );
  }

  // The margin of 4 is the white edge a scanner needs to find the code. A ticket can come without its code.
  const qrOf = async (code: string) => code && `data:image/svg+xml;base64,${Buffer.from(await QRCode.toString(code, { type: "svg", margin: 4, errorCorrectionLevel: "M" })).toString("base64")}`;
  const tickets = await Promise.all(order.tickets.map(async (t) => ({ ...t, qr: await qrOf(t.code) })));
  const many = tickets.length > 1;
  return (
    <Page>
      <PaidNote code={order.code}>
        <strong>{order.total > 0 ? "Payment successful" : "You're booked"}</strong>
        <p>{order.total > 0 && `${formatInr(order.total)} received. `}Your {many ? "tickets are" : "ticket is"} ready.</p>
      </PaidNote>
      <div className="no-print">
        <Stepper steps={STEPS} current={5} />
      </div>
      <div className={`checkout-layout ${styles.finish}`}>
        <div className="checkout-main">
          <h1 className="display-2 italic">Your {many ? "tickets are" : "ticket is"} booked.</h1>
          <p className="lede step-lede">
            Booking reference <strong className={styles.ref}>{order.code}</strong>. {many ? "Show one QR code per person at the gate." : "Show this QR code at the gate."}
          </p>
          {after.done && <p className={`lede step-lede ${styles.done}`}>{after.done}</p>}
          {after.link && <p className="no-print tw:mt-[20px]"><a href={after.link} className="btn solid" rel="noreferrer">Join online</a></p>}

          <TicketReel count={tickets.length}>
            {tickets.map((t) => (
              <article className={styles.ticket} key={t.position}>
                <div className={styles.face}>
                  <span className={`logo-art no-print ${styles.mark}`} aria-hidden="true" />
                  <h2>{event.title}</h2>
                  <dl>
                    <div><dt>Date</dt><dd>{formatDays(event.startsAt, event.duration)}</dd></div>
                    <div><dt>Time</dt><dd>{formatTime(event.startsAt)}</dd></div>
                    <div><dt>Venue</dt><dd>{event.venue}</dd></div>
                  </dl>
                  <p className={styles.kind}>{t.name}{many && <span>Ticket {t.position} of {tickets.length}</span>}</p>
                </div>
                <div className={styles.stub}>
                  {t.qr ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element -- an inline QR, nothing to optimize */}
                      <img src={t.qr} alt={`QR code for ticket ${t.position}`} width="232" height="232" />
                      <p className={styles["ticket-code"]}>{t.code.match(/.{1,4}/g)!.join(" ")}</p>
                    </>
                  ) : (
                    <p>We couldn&apos;t show this ticket&apos;s QR code. Contact us on {CONTACT.phone} with your booking reference.</p>
                  )}
                </div>
              </article>
            ))}
          </TicketReel>

          {after.notes.length > 0 && <div className={styles.notes}>{after.notes.map((n) => <p key={n.name}><strong>{n.name}</strong> {n.note}</p>)}</div>}
          {after.canAnswer && <div className={styles.notes}><AfterBooking token={token} list={after.questions} given={order.answers} note={after.formNote} /></div>}
        </div>
        <div>
          <div className={`no-print ${styles.save}`}>
            <PrintButton />
          </div>
          <p className={`no-print ${styles.note}`}>We&apos;re also sending your {many ? "tickets" : "ticket"} to {order.buyer.email}. Anyone with this page&apos;s link can use {many ? "them" : "it"}, so keep it private.</p>
          <Receipt {...summary} code={order.code} bookedBy={order.buyer.name} />
          {(order.refund?.state || order.refund?.until) && <RefundRequest token={token} state={order.refund.state} email={order.buyer.email} />}
          {order.provider === "test" && <p className={styles.note}>This was a test payment. No money was taken.</p>}
          <p className="no-print tw:mt-[28px]"><a href={`${SITE_URL}/experiences`} className="text-link">← Back to Experiences</a></p>
        </div>
      </div>
    </Page>
  );
}
