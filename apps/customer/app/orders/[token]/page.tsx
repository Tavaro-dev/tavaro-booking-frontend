import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { getOrder } from "@tavaro/core/orders";
import { Notice, Page } from "@/components/Layout";
import { Stepper } from "@/components/Stepper";
import { PaymentPanel, PrintButton } from "@/features/ticket-booking/PaymentPanel";
import { AfterBooking } from "@/features/ticket-booking/AfterBooking";
import { refundText, STEPS, TicketSummary } from "@/features/ticket-booking/shared";
import { formatWhen } from "@tavaro/ui/format";
import { CONTACT, SITE_URL } from "@/lib/site";
import styles from "@/features/ticket-booking/ticket-booking.module.css";

export const metadata: Metadata = { title: "Your booking | Tavaro", robots: { index: false, follow: false } };

const load = cache(getOrder);

export default async function OrderPage(props: PageProps<"/orders/[token]">) {
  const { token } = await props.params;
  const order = await load(token);
  if (!order) notFound();
  const { event, after } = order;
  const summary = { title: event.title, startsAt: event.startsAt, venue: event.venue, imageSrc: event.imageSrc, imageAlt: event.imageAlt, items: order.items, total: order.total, extras: order.extras, discount: order.discount, fee: order.fee, gst: order.gst ?? 0, organizer: after.organizer, gstin: after.gstin, refunds: refundText(after.refundDays, event.startsAt) };
  const again = <a href={`/events/${event.id}`} className="btn solid">Book Again</a>;

  if (order.status === "pending") {
    return (
      <Page>
        <Stepper steps={STEPS} current={4} />
        <div className="checkout-layout">
          <div className="checkout-main">
            <PaymentPanel
              token={token}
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
            ? "We could only hold them for a short time. If you have just paid, refresh this page in a minute: your payment is safe."
            : "Nothing was charged. You can choose your tickets again."}
        </Notice>
      </Page>
    );
  }

  const tickets = await Promise.all(
    order.tickets.map(async (t) => ({ ...t, qr: `data:image/svg+xml;base64,${Buffer.from(await QRCode.toString(t.code, { type: "svg", margin: 1, errorCorrectionLevel: "M" })).toString("base64")}` })),
  );
  return (
    <Page>
      <div className="no-print">
        <Stepper steps={STEPS} current={5} />
      </div>
      <div className={`center-col ${styles["ticket-confirm"]}`}>
        <p className="eyebrow center no-line status-eyebrow">Booking Confirmed</p>
        <h1 className="display-2 italic step-title">Thank you. Your tickets are booked.</h1>
        <p className="lede step-lede wide">
          Booking reference <strong className={styles["booking-ref"]}>{order.code}</strong>. Show one QR code per person at the gate.
        </p>
        {after.done && <p className={`lede step-lede wide ${styles.done}`}>{after.done}</p>}
        {after.link && <p className="no-print"><a href={after.link} className="btn solid" rel="noreferrer">Join Online</a></p>}
        <p className="lede step-lede no-print">Save or bookmark this page: it is the only place your tickets are shown. Keep its address private.</p>
      </div>

      <div className={styles["ticket-grid"]}>
        {tickets.map((t) => (
          <article className={styles.ticket} key={t.code}>
            <p className="enhance-item-name">{event.title}</p>
            <p className="enhance-item-desc">{formatWhen(event.startsAt)}</p>
            <p className="enhance-item-desc">{event.venue}</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- an inline QR, nothing to optimize */}
            <img src={t.qr} alt={`QR code for ticket ${t.position}`} />
            <p className={styles["ticket-code"]}>{t.code.match(/.{4}/g)!.join(" ")}</p>
            <p className="enhance-item-desc">
              {t.name} · {t.position} of {tickets.length}
            </p>
          </article>
        ))}
      </div>

      {after.notes.length > 0 && <div className={styles.notes}>{after.notes.map((n) => <p key={n.name}><strong>{n.name}</strong> {n.note}</p>)}</div>}
      {after.canAnswer && <div className={styles.notes}><AfterBooking token={token} list={after.questions} given={order.answers} note={after.formNote} /></div>}
      <TicketSummary {...summary} bookedBy={order.buyer.name} />
      {order.provider === "test" && (
        <p className={`${styles["checkout-demo-notice"]} ${styles["ticket-receipt-notice"]}`}>This was a test payment. No money was taken.</p>
      )}
      <div className={`step-actions center no-print ${styles["ticket-receipt-actions"]}`}>
        <PrintButton />
        <a href={`${SITE_URL}/experiences`} className="btn">
          Back to Experiences
        </a>
      </div>
    </Page>
  );
}
