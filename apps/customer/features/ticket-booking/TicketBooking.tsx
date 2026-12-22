"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { maxCount, type Buyer, type EventInfo } from "@tavaro/core/rules";
import { placeOrderAction } from "@/app/actions";
import { Stepper } from "@/components/Stepper";
import { CartStep } from "./CartStep";
import { DetailsStep } from "./DetailsStep";
import { SelectTicketsStep } from "./SelectTicketsStep";
import { STEPS, TicketSummary } from "./shared";

const EMPTY: Buyer = { name: "", email: "", phone: "", address: "", city: "", state: "", postal: "" };

/** Steps 1 to 3. Placing the order holds the tickets and moves to its own page for payment. */
export function TicketBooking({ event }: { event: EventInfo }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [slotId, setSlotId] = useState((event.slots.find((s) => s.left > 0) ?? event.slots[0]).id);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [details, setDetails] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // A refresh can drop a slot that has just started.
  const slot = event.slots.find((s) => s.id === slotId) ?? event.slots[0];
  const max = (id: string) => maxCount(event.ticketTypes.find((t) => t.id === id)!, event.ticketTypes, slot, counts);
  const lines = event.ticketTypes.map((t) => ({ ...t, count: counts[t.id] ?? 0 })).filter((l) => l.count > 0);
  const total = lines.reduce((sum, l) => sum + l.count * l.price, 0);

  const setCount = (id: string, count: number) => setCounts((c) => ({ ...c, [id]: Math.max(0, Math.min(max(id), count)) }));
  const chooseSlot = (id: string) => {
    setSlotId(id);
    setCounts({}); // each slot has its own places left
  };
  const goTo = (next: number) => {
    setError(null);
    setStep(next);
    window.scrollTo({ top: 0 });
  };

  const submit = async (buyer: Buyer) => {
    setDetails(buyer);
    setError(null);
    setBusy(true);
    try {
      const result = await placeOrderAction({ slotId: slot.id, items: lines.map((l) => ({ ticketTypeId: l.id, count: l.count })), buyer });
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
      <Stepper steps={STEPS} current={step} />
      <div className="checkout-layout">
        <div className="checkout-main">
          {step === 1 && (
            <SelectTicketsStep event={event} slot={slot} onSlot={chooseSlot} counts={counts} max={max} setCount={setCount} total={total} onNext={() => goTo(2)} />
          )}
          {step === 2 && <CartStep lines={lines} startsAt={slot.startsAt} venue={event.venue} max={max} setCount={setCount} onBack={() => goTo(1)} onNext={() => goTo(3)} />}
          {step === 3 && <DetailsStep details={details} busy={busy} error={error} onBack={() => goTo(2)} onSubmit={submit} />}
        </div>
        <TicketSummary {...event} startsAt={slot.startsAt} items={lines} total={total} />
      </div>
    </>
  );
}
