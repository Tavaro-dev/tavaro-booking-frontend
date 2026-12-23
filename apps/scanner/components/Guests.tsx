"use client";

import { useEffect, useState } from "react";
import type { GateGuest } from "@tavaro/core/gate";
import { formatTime } from "@tavaro/ui/format";
import { sure } from "@tavaro/ui/sure";
import { send, setArrived } from "@/lib/send";
import styles from "./gate.module.css";

const NO_SIGNAL = "We couldn't reach the server. Check the signal, then try again.";

function Guest({ guest, slotId, onChange }: { guest: GateGuest; slotId: string; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const { tickets } = guest;
  const waiting = tickets.filter((t) => !t.at);
  const inside = tickets.length - waiting.length;

  const change = async (ids: string[], arrived: boolean) => {
    setBusy(true);
    setSaid("");
    try {
      const changed = await setArrived(slotId, ids, arrived);
      if (changed.length < ids.length) setSaid(arrived ? guest.list ? "Some of these people were already in, or were taken off the list." : "Some of these tickets were already in, or the booking was cancelled." : "This was already undone.");
      onChange();
    } catch {
      setSaid(NO_SIGNAL);
    }
    setBusy(false);
  };

  return (
    <details className={styles.guest}>
      <summary>
        <strong>{guest.name}</strong>
        <span className={styles.stubs} aria-hidden="true">{tickets.map((t) => <i key={t.id} data-in={t.at ? "" : undefined} />)}</span>
        <span>{guest.list ? `Guest list: ${guest.list}` : guest.code}</span>
        <span>{inside === tickets.length ? "All in" : `${inside} of ${tickets.length} in`}</span>
      </summary>
      {guest.extras.length > 0 && <p><b>Add-ons:</b> {guest.extras.map((x) => `${x.name} (${x.count})`).join(", ")}</p>}
      {guest.answers.map((a, n) => <p key={n}><b>{a.question}</b> {a.value}</p>)}
      <ul>
        {tickets.map((t) => (
          <li key={t.id}>
            <span>{t.position}. {t.name}{t.section && `, ${t.section}`}</span>
            {t.at ? (
              <span className={styles.in}>
                In at {formatTime(t.at)}
                <button
                  type="button"
                  disabled={busy}
                  aria-label={`Undo ${t.name} ${t.position}`}
                  onClick={async () => {
                    if (await sure(`Undo this entry?\n${guest.list ? `This place on ${guest.name}'s entry` : `Ticket ${t.position} of ${guest.name}`} can then be used again.`, "Undo entry")) change([t.id], false);
                  }}
                >
                  Undo
                </button>
              </span>
            ) : waiting.length > 1 && (
              <button type="button" disabled={busy} aria-label={`Let in ${t.name} ${t.position}`} onClick={() => change([t.id], true)}>Let in</button>
            )}
          </li>
        ))}
      </ul>
      {waiting.length > 0 && (
        <button type="button" className={`btn solid sm ${styles.all}`} disabled={busy} onClick={() => change(waiting.map((t) => t.id), true)}>
          {waiting.length === 1 ? "Let in" : inside ? `Let in the other ${waiting.length}` : `Let in all ${waiting.length}`}
        </button>
      )}
      <p role="status">{said}</p>
    </details>
  );
}

export function Guests({ slotId }: { slotId: string }) {
  const [search, setSearch] = useState("");
  const [asked, setAsked] = useState(0);
  const [found, setFound] = useState<{ guests: GateGuest[]; more: boolean }>();
  const [problem, setProblem] = useState(false);

  useEffect(() => {
    let old = false; // a slow answer to an earlier search must not replace a newer one
    const timer = setTimeout(async () => {
      try {
        const result = await send<{ guests: GateGuest[]; more: boolean }>("POST", `/api/gate/${slotId}/guests`, { search });
        if (old) return;
        setFound(result);
        setProblem(false);
      } catch {
        if (!old) setProblem(true);
      }
    }, 250);
    return () => {
      old = true;
      clearTimeout(timer);
    };
  }, [slotId, search, asked]);

  useEffect(() => {
    const reload = () => setAsked((n) => n + 1);
    window.addEventListener("gate-arrivals", reload);
    return () => window.removeEventListener("gate-arrivals", reload);
  }, []);

  return (
    <>
      <label className="field">
        <span>Name, phone, email, code or list</span>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} maxLength={100} />
      </label>
      {problem && (
        <div className={styles.note} role="alert">
          <p>{NO_SIGNAL}</p>
          <button type="button" className="btn sm" onClick={() => setAsked(asked + 1)}>Try again</button>
        </div>
      )}
      <div className={styles.guests}>
        {found?.guests.map((g) => <Guest key={g.id} guest={g} slotId={slotId} onChange={() => setAsked((n) => n + 1)} />)}
      </div>
      <p role="status" className={styles.end}>
        {!found ? (problem ? "" : "Loading guests...")
          : found.more ? "These are the first 50. Search to find someone else."
          : found.guests.length ? ""
          : search.trim() ? "Nobody for this date matches. Try part of the name, or the booking code." : "No bookings or guest lists for this date yet."}
      </p>
    </>
  );
}
