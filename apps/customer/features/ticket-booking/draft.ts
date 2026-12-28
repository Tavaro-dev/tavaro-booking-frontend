import type { Chosen } from "@tavaro/core/offer";
import type { Buyer } from "@tavaro/core/rules";
import type { Given } from "./DetailsStep";

/** What was chosen and typed, kept in this tab until its order is paid, so a refresh or changing tickets doesn't start from nothing. */
export type Draft = { eventId: string; slotId: string; counts: Record<string, number>; amounts: Record<string, number>; extras: Chosen[]; code: string; details: Buyer; given: Given };

const KEY = "tavaro:draft";

export const keepDraft = (draft: Draft) => { try { sessionStorage.setItem(KEY, JSON.stringify(draft)); } catch {} };
export const dropDraft = () => { try { sessionStorage.removeItem(KEY); } catch {} };
export function readDraft(eventId: string): Draft | undefined {
  try {
    const draft = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Draft | null;
    return draft?.eventId === eventId ? draft : undefined;
  } catch { return undefined; }
}
