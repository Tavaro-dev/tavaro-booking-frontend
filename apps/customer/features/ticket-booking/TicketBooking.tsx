"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Buyer, EventInfo } from "@tavaro/core/rules";
import { placeOrderAction } from "@/app/actions";
import { Stepper } from "@/components/Stepper";
import { CartStep } from "./CartStep";
import { DetailsStep, type Given } from "./DetailsStep";
import { SelectTicketsStep } from "./SelectTicketsStep";
import { refundText, STEPS, TicketSummary } from "./shared";
import { useCart } from "./useCart";

/** Steps 1 to 3. Placing the order holds the tickets and moves to its own page for payment. */
export function TicketBooking({ event, now }: { event: EventInfo; /** India time on the server. */ now: string }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cart = useCart(event, now);
  const { slot, lines, sums, settings } = cart;

  const goTo = (next: number) => {
    setError(null);
    setStep(next);
    window.scrollTo({ top: 0, behavior: "instant" }); // a new step starts at its top, without gliding there
  };

  const submit = async (buyer: Buyer, answers: Given) => {
    cart.keep(buyer, answers);
    setError(null);
    setBusy(true);
    try {
      const result = await placeOrderAction({ eventId: event.id, slotId: slot.id, items: lines.map((l) => ({ ticketTypeId: l.id, count: l.count, ...(l.rules.donation && { amount: sums.lines.find((x) => x.id === l.id)!.price }) })), buyer, extras: cart.chosen, code: cart.code, answers });
      if ("token" in result) return router.push(`/orders/${result.token}`); // stays busy until the page changes
      setError(result.error);
      router.refresh(); // show what is really left
    } catch {
      setError("We couldn't reach the server. Please check your connection and try again.");
    }
    setBusy(false);
  };

  return (
    <>
      <Stepper steps={STEPS} current={step} onStep={busy ? undefined : goTo} />
      <div className="checkout-layout">
        <div className="checkout-main">
          {step === 1 && (
            <SelectTicketsStep event={event} types={cart.types} now={now} code={cart.code} onCode={cart.onCode} slot={slot} onSlot={cart.chooseSlot} counts={cart.counts} codeNote={cart.codeNote} max={cart.max} setCount={cart.setCount} total={sums.total} onNext={() => goTo(2)} />
          )}
          {step === 2 && <CartStep lines={lines} sums={sums} slot={slot} venue={event.venue} duration={event.duration} settings={settings} now={now} chosen={cart.chosen} choose={cart.choose} setAmount={cart.setAmount} max={cart.max} setCount={(id, n) => cart.setCount(id, n < cart.types.find((t) => t.id === id)!.rules.min ? 0 : n)} onBack={() => goTo(1)} onNext={() => goTo(3)} />}
          {step === 3 && <DetailsStep details={cart.details} questions={cart.questions} given={cart.given} note={settings.formNote} minutes={settings.minutes} free={sums.total === 0} busy={busy} error={error} onBack={() => goTo(2)} onKeep={cart.keep} onSubmit={submit} />}
        </div>
        <TicketSummary {...event} startsAt={slot.startsAt} items={lines.map((l, i) => ({ name: l.name, count: l.count, price: sums.lines[i].price }))} extras={sums.extras} discount={sums.discount} fee={sums.fee} gst={settings.gstMode === "include" ? 0 : sums.gst} total={sums.total} organizer={settings.organizer} gstin={settings.gstin} refunds={cart.types.some((t) => t.price > 0 || t.rules.donation) ? refundText(settings.refundDays, slot.startsAt) : ""} />
      </div>
    </>
  );
}
