import type { Draft } from "./draft.ts";

export type Sent = { id?: string; version?: number; data: string; /** Left out when the photo hasn't changed. */ cover?: string };
export type Answer = { id: string; version: number } | { error: string; conflict: boolean };
/** `conflict`: a teammate saved the same event, so nothing is sent until someone chooses. */
export type Saving = "" | "busy" | "yes" | "failed" | "conflict";
type At = { id: string; version: number; /** The photo as it was last sent. */ cover: string };

/** Saves an event while it is being written: one save at a time, always the newest, and again until it works. `onFirst` gets the id of a new one. */
export function saver(send: (x: Sent) => Promise<Answer>, onState: (s: Saving, why: string) => void, onFirst: (id: string) => void, wait = 800, again = 5000) {
  let at: At | null = null;
  let next: Draft | null = null;
  let run: Promise<void> | null = null;
  let stop = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const work = async () => {
    while (next && !stop) {
      const d: Draft = next;
      next = null;
      onState("busy", "");
      const { cover, ...data } = d;
      const r = await send({ id: at?.id, version: at?.version, data: JSON.stringify(data), ...(cover !== (at?.cover ?? "") && { cover }) }).catch((): Answer => ({ error: "We couldn't reach the booking system.", conflict: false }));
      if ("id" in r) {
        const isNew = !at;
        at = { id: r.id, version: r.version, cover };
        if (isNew) onFirst(r.id);
        continue;
      }
      next ??= d;
      stop = r.conflict;
      if (!stop) timer = setTimeout(flush, again);
      return onState(stop ? "conflict" : "failed", r.error);
    }
    if (!stop) onState("yes", "");
  };
  /** Sends what is not saved yet. Resolves once it is, or once it failed. */
  const flush = (): Promise<void> => {
    clearTimeout(timer);
    return (run ??= work().finally(() => { run = null; }));
  };

  return {
    flush,
    save(d: Draft, now = false) {
      next = d;
      clearTimeout(timer);
      timer = setTimeout(flush, now ? 0 : wait);
    },
    unsaved: () => !!(next || run),
    /** It was opened from what is stored. */
    opened(x: At) { at = x; },
    /** Writes over what a teammate saved. Null when they deleted it, and then it is saved as a new one. */
    replace(theirs: At | null) { at = theirs; stop = false; return flush(); },
    id: () => at?.id,
  };
}
