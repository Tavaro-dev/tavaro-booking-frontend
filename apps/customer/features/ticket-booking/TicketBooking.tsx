"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { asked, priceCart, type Chosen, type Promo } from "@tavaro/core/offer";
import { maxCount, type Buyer, type EventInfo, type TicketType } from "@tavaro/core/rules";
import { placeOrderAction, useCodeAction as findCode } from "@/app/actions";
import { Stepper } from "@/components/Stepper";
import { CartStep } from "./CartStep";
import { DetailsStep, type Given } from "./DetailsStep";
import { keepDraft, readDraft } from "./draft";
import { SelectTicketsStep } from "./SelectTicketsStep";
import { refundText, STEPS, TicketSummary } from "./shared";

const EMPTY: Buyer = { name: "", email: "", phone: "", address: "", city: "", state: "", postal: "" };

/** Steps 1 to 3. Placing the order holds the tickets and moves to its own page for payment. */
export function TicketBooking({ event, now }: { event: EventInfo; /** India time on the server. */ now: string }) {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [slotId, setSlotId] = useState((event.slots.find((s) => s.left > 0) ?? event.slots[0]).id);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const [extras, setExtras] = useState<Chosen[]>([]);
  const [code, setCode] = useState<{ text: string; promo: Promo; types: TicketType[] } | null>(null);
  const [details, setDetails] = useState(EMPTY);
  const [given, setGiven] = useState<Given>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // A refresh can drop a slot that has just started.
  const slot = event.slots.find((s) => s.id === slotId) ?? event.slots[0];
  const types = code ? [...event.ticketTypes, ...code.types] : event.ticketTypes;
  const settings = code ? { ...event.settings, promos: [...event.settings.promos, code.promo] } : event.settings;
  const max = (id: string) => maxCount(types.find((t) => t.id === id)!, types, slot, counts);
  const lines = types.map((t) => ({ ...t, count: counts[t.id] ?? 0, amount: amounts[t.id] })).filter((l) => l.count > 0);
  const keys = lines.map((l) => l.rules.key);
  const chosen = extras.filter((x) => { const needs = settings.addons.find((a) => a.id === x.id)?.needs; return !needs || keys.includes(needs); });
  const sums = priceCart(lines, chosen, settings, code?.text ?? "", now);
  const questions = asked(settings, lines.map((l) => ({ key: l.rules.key, count: l.count })), "before");

  const setCount = (id: string, count: number) => setCounts((c) => ({ ...c, [id]: Math.max(0, Math.min(max(id), count)) }));
  const chooseSlot = (id: string) => {
    setSlotId(id);
    setCounts({}); // each slot has its own places left
    setExtras([]);
  };
  const choose = (id: string, count: number, amount?: number) => setExtras((x) => [...x.filter((c) => c.id !== id), ...(count > 0 ? [{ id, count, ...(amount !== undefined && { amount }) }] : [])]);
  const onCode = async (text: string) => {
    if (!text) {
      setCode(null);
      setCounts((c) => Object.fromEntries(Object.entries(c).filter(([id]) => event.ticketTypes.some((t) => t.id === id))));
      return "";
    }
    try {
      const found = await findCode(event.id, text);
      if (!found) return "That code doesn't work for this event.";
      setCode({ text: text.toUpperCase(), promo: found.promo, types: found.ticketTypes });
      return "";
    } catch {
      return "We couldn't reach the server. Please try again.";
    }
  };
  // Back from an order that wasn't paid: fill in what was there, as far as the places left allow.
  const refill = useEffectEvent(() => {
    const draft = readDraft(event.id);
    if (!draft) return;
    setDetails(draft.details);
    setGiven(draft.given);
    const was = event.slots.find((s) => s.id === draft.slotId && s.left > 0);
    if (!was) return; // that time has gone, and its tickets with it
    const fits = { ...draft.counts };
    for (const t of event.ticketTypes) fits[t.id] = Math.min(fits[t.id] ?? 0, maxCount(t, event.ticketTypes, was, fits));
    setSlotId(was.id);
    setCounts(fits);
    setAmounts(draft.amounts);
    setExtras(draft.extras);
    if (draft.code) void onCode(draft.code);
  });
  // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser has the draft, so it can't be there on the first render
  useEffect(() => refill(), []);

  const goTo = (next: number) => {
    setError(null);
    setStep(next);
    window.scrollTo({ top: 0, behavior: "instant" }); // a new step starts at its top, without gliding there
  };

  const submit = async (buyer: Buyer, answers: Given) => {
    setDetails(buyer);
    setGiven(answers);
    setError(null);
    setBusy(true);
    try {
      const result = await placeOrderAction({ eventId: event.id, slotId: slot.id, items: lines.map((l) => ({ ticketTypeId: l.id, count: l.count, ...(l.rules.donation && { amount: sums.lines.find((x) => x.id === l.id)!.price }) })), buyer, extras: chosen, code: code?.text ?? "", answers });
      if ("token" in result) {
        keepDraft({ eventId: event.id, slotId: slot.id, counts, amounts, extras, code: code?.text ?? "", details: buyer, given: answers });
        return router.push(`/orders/${result.token}`); // stays busy until the page changes
      }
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
            <SelectTicketsStep event={event} types={types} now={now} code={code?.text ?? ""} onCode={onCode} slot={slot} onSlot={chooseSlot} counts={counts} max={max} setCount={setCount} total={sums.total} onNext={() => goTo(2)} />
          )}
          {step === 2 && <CartStep lines={lines} sums={sums} slot={slot} venue={event.venue} settings={settings} now={now} chosen={chosen} choose={choose} setAmount={(id, n) => setAmounts((a) => ({ ...a, [id]: n }))} max={max} setCount={(id, n) => setCount(id, n < types.find((t) => t.id === id)!.rules.min ? 0 : n)} onBack={() => goTo(1)} onNext={() => goTo(3)} />}
          {step === 3 && <DetailsStep details={details} questions={questions} given={given} note={settings.formNote} minutes={settings.minutes} free={sums.total === 0} busy={busy} error={error} onBack={() => goTo(2)} onKeep={(d, g) => { setDetails(d); setGiven(g); }} onSubmit={submit} />}
        </div>
        <TicketSummary {...event} startsAt={slot.startsAt} items={lines.map((l, i) => ({ name: l.name, count: l.count, price: sums.lines[i].price }))} extras={sums.extras} discount={sums.discount} fee={sums.fee} gst={settings.gstMode === "include" ? 0 : sums.gst} total={sums.total} organizer={settings.organizer} gstin={settings.gstin} refunds={types.some((t) => t.price > 0 || t.rules.donation) ? refundText(settings.refundDays, slot.startsAt) : ""} />
      </div>
    </>
  );
}
