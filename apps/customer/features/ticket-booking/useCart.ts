import { useEffect, useEffectEvent, useState } from "react";
import { asked, priceCart, type Chosen, type Promo } from "@tavaro/core/offer";
import { maxCount, type Buyer, type EventInfo, type TicketType } from "@tavaro/core/rules";
import { useCodeAction as findCode } from "@/app/actions";
import type { Given } from "./DetailsStep";
import { keepDraft, readDraft } from "./draft";

const EMPTY: Buyer = { name: "", email: "", phone: "", address: "", city: "", state: "", postal: "", news: false };

/** What has been chosen and typed so far, and what it costs. `now` is India time on the server. */
export function useCart(event: EventInfo, now: string) {
  const [slotId, setSlotId] = useState((event.slots.find((s) => s.left > 0) ?? event.slots[0]).id);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const [extras, setExtras] = useState<Chosen[]>([]);
  const [code, setCode] = useState<{ text: string; promo: Promo; types: TicketType[] } | null>(null);
  const [details, setDetails] = useState(EMPTY);
  const [given, setGiven] = useState<Given>([]);
  const [ready, setReady] = useState(false); // what this tab kept has been read, so it can be written again

  // A refresh can drop a slot that has just started.
  const slot = event.slots.find((s) => s.id === slotId) ?? event.slots[0];
  const types = code ? [...event.ticketTypes, ...code.types] : event.ticketTypes;
  const settings = code ? { ...event.settings, promos: [...event.settings.promos, code.promo] } : event.settings;
  const max = (id: string) => maxCount(types.find((t) => t.id === id)!, types, slot, counts);
  const lines = types.map((t) => ({ ...t, count: counts[t.id] ?? 0, amount: amounts[t.id] })).filter((l) => l.count > 0);
  const keys = lines.map((l) => l.rules.key);
  const chosen = extras.filter((x) => { const needs = settings.addons.find((a) => a.id === x.id)?.needs; return !needs || keys.includes(needs); });
  const sums = priceCart(lines, chosen, settings, code?.text ?? "", now);
  // A code can have fewer uses left than there are tickets in the cart.
  const covered = sums.lines.reduce((n, l) => n + (code && l.promo === code.promo.id ? l.covers : 0), 0);
  const codeNote = covered > 0 && covered === code?.promo.limit && lines.reduce((n, l) => n + l.count, 0) > covered ? `It can only be used for ${covered} more ${covered === 1 ? "ticket" : "tickets"}, so the rest are at the full price.` : "";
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
  // After a refresh, or back from an order that wasn't paid: fill in what was there, as far as the places left allow.
  const refill = useEffectEvent(() => {
    setReady(true);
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
  useEffect(() => {
    // Only looking at another event doesn't throw away what was chosen for the last one.
    const started = Object.values(counts).some((n) => n > 0) || Object.values(details).some(Boolean);
    if (ready && (started || readDraft(event.id))) keepDraft({ eventId: event.id, slotId: slot.id, counts, amounts, extras, code: code?.text ?? "", details, given });
  }, [ready, event.id, slot.id, counts, amounts, extras, code, details, given]);

  const keep = (buyer: Buyer, answers: Given) => { setDetails(buyer); setGiven(answers); };
  return {
    slot, types, settings, lines, chosen, sums, questions, counts, details, given, code: code?.text ?? "", codeNote,
    max, setCount, chooseSlot, choose, onCode, keep,
    setAmount: (id: string, n: number) => setAmounts((a) => ({ ...a, [id]: n })),
  };
}
