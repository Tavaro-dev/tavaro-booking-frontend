"use client";

import type { CustomerPage } from "@tavaro/core/organizer";
import { FILTERS, HABITS, type Only } from "@/lib/customers";
import styles from "./customers.module.css";
import ui from "./ui.module.css";

/** Narrows the customers down. Every choice is in the web address, and the download follows it. */
export function CustomerFilters({ only, choices, onAsk }: { only: Only; choices: CustomerPage["choices"]; onAsk: (x: Record<string, string>) => void }) {
  const none = Object.fromEntries(FILTERS.map((x) => [x, ""]));
  const chosen = Object.entries(only) as [keyof Only, string][];
  const said: Record<keyof Only, (v: string) => string> = {
    event: (v) => `Booked ${choices.events.find((e) => e.id === v)?.title ?? v}`, city: (v) => `From ${v}`, min: (v) => `Spent ₹${Number(v).toLocaleString("en-IN")} or more`,
    from: (v) => `Booked from ${v}`, to: (v) => `Booked until ${v}`, label: (v) => v, habit: (v) => HABITS[v as keyof typeof HABITS],
  };
  const pick = (name: keyof Only, label: string, all: string, list: (readonly [string, string])[]) => (
    <label>{label}<select name={name} defaultValue={list.find(([v]) => v.toLowerCase() === only[name]?.toLowerCase())?.[0] ?? ""}><option value="">{all}</option>{list.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
  );
  // One that isn't on the list any more still shows what it is.
  const has = (list: string[], v?: string) => (v && !list.some((x) => x.toLowerCase() === v.toLowerCase()) ? [v, ...list] : list).map((x) => [x, x] as const);
  return (
    <div className={styles.narrow}>
      <details>
        <summary>Filters{chosen.length > 0 && ` (${chosen.length})`}</summary>
        <form key={JSON.stringify(only)} onSubmit={(e) => { e.preventDefault(); onAsk({ ...none, ...Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v)])) }); }}>
          {pick("event", "Booked this event", "Any event", choices.events.map((e) => [e.id, e.title]))}
          {pick("city", "City", "Any city", has(choices.cities, only.city))}
          {pick("label", "Label", "Any label", has(choices.labels, only.label))}
          {pick("habit", "Habit", "Any", Object.entries(HABITS))}
          <label>Spent at least (₹)<input name="min" type="number" inputMode="numeric" min={1} max={99_999_999} step={1} defaultValue={only.min} placeholder="Any amount" /></label>
          <label>Booked from<input name="from" type="date" defaultValue={only.from} /></label>
          <label>Booked until<input name="to" type="date" defaultValue={only.to} /></label>
          <button type="submit" className="btn solid sm">Show</button>
        </form>
      </details>
      {chosen.length > 0 && (
        <div className={styles.chosen}>
          {chosen.map(([k, v]) => <button key={k} type="button" aria-label={`Remove filter: ${said[k](v)}`} onClick={() => onAsk({ [k]: "" })}>{said[k](v)} <span aria-hidden="true">×</span></button>)}
          <button type="button" className={ui.link} onClick={() => onAsk(none)}>Clear all</button>
        </div>
      )}
    </div>
  );
}
