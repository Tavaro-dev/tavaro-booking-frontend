"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import type { CheckIn } from "@tavaro/core/gate";
import { formatTime, formatWhen } from "@tavaro/ui/format";
import styles from "./gate.module.css";

type Shown = CheckIn | { outcome: "offline" };
type Tone = "good" | "warn" | "bad";

const ago = (s: number) => (s < 5 ? "just now" : s < 90 ? `${s} seconds ago` : s < 5400 ? `${Math.round(s / 60)} minutes ago` : `${Math.round(s / 3600)} hours ago`);

function describe(r: Shown): { tone: Tone; title: string; lines: string[] } {
  switch (r.outcome) {
    case "enter":
      return { tone: "good", title: "Let in", lines: [r.guest, `${r.ticket} · guest ${r.position} of ${r.of}`] };
    case "used":
      return { tone: "warn", title: "Already used", lines: [`Scanned at ${formatTime(r.at)}, ${ago(r.secondsAgo)}, by ${r.by}`, `${r.guest} · ${r.ticket}`] };
    case "wrong-date":
      return { tone: "bad", title: "Wrong date", lines: [`This ticket is for ${r.title}`, formatWhen(r.startsAt)] };
    case "cancelled":
      return { tone: "bad", title: "Cancelled", lines: ["This booking was cancelled", r.guest] };
    case "unknown":
      return { tone: "bad", title: "Not a valid ticket", lines: ["We have no ticket with this code"] };
    case "offline":
      return { tone: "warn", title: "Not checked", lines: ["We couldn't reach the server. Check the signal, then scan the same ticket again.", "If it then says it was used moments ago by you, let the guest in."] };
  }
}

/** Shows the camera and calls `onCode` with each QR it reads, until `paused`. */
function Camera({ paused, onCode }: { paused: boolean; onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState("");
  const [visible, setVisible] = useState(true);
  const [attempt, setAttempt] = useState(0);

  // Phones stop the camera when the screen locks or another app opens, so it is started afresh on return.
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    if (!visible) return;
    let stopped = false;
    let stream: MediaStream | undefined;
    let lock: WakeLockSentinel | undefined;
    (async () => {
      try {
        if (!navigator.mediaDevices) throw new Error("no camera");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } });
        if (stopped || !video.current) return stream.getTracks().forEach((t) => t.stop());
        video.current.srcObject = stream;
        await video.current.play();
        setProblem("");
      } catch (e) {
        if (stopped) return;
        setProblem(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "The camera is blocked. Allow it for this site in your browser's settings, or type the code below."
            : "We couldn't open the camera. Type the code below, or try again.",
        );
        return;
      }
      lock = await navigator.wakeLock?.request("screen").catch(() => undefined); // keeps the screen on, where the phone allows it
      if (stopped) lock?.release();
    })();
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
      lock?.release();
    };
  }, [visible, attempt]);

  useEffect(() => {
    if (paused) return;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    const timer = setInterval(() => {
      if (document.querySelector("dialog[open]")) return; // the menu covers the result, so a scan now would go unseen
      const v = video.current;
      if (!v || v.readyState < 2 || !v.videoWidth) return;
      // The middle square, as shown on screen, small enough for any phone to read several times a second.
      const side = Math.min(v.videoWidth, v.videoHeight);
      canvas.width = canvas.height = Math.min(side, 600);
      context.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
      const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
      const found = jsQR(data, width, height, { inversionAttempts: "dontInvert" });
      if (found?.data) {
        clearInterval(timer);
        onCode(found.data);
      }
    }, 150);
    return () => clearInterval(timer);
  }, [paused, onCode]);

  return (
    <>
      <video ref={video} playsInline muted className={styles.video} aria-label="Camera view" />
      {problem && (
        <div className={styles.problem} role="alert">
          <p>{problem}</p>
          <button type="button" className="btn sm" onClick={() => setAttempt(attempt + 1)}>Try Again</button>
        </div>
      )}
    </>
  );
}

/**
 * How many are in: after each scan, and every 15 seconds as other gates let people in. Not router.refresh():
 * with no signal that reloads the whole page, which would wipe the result a guest is waiting on.
 */
export function Count({ slotId, ...start }: { slotId: string; arrived: number; sold: number }) {
  const [count, setCount] = useState(start);
  useEffect(() => {
    const update = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(`/api/gate/${slotId}`, { signal: AbortSignal.timeout(10_000) });
        if (res.ok) setCount(await res.json());
      } catch {} // no signal: keep the last count
    };
    const timer = setInterval(update, 15_000);
    window.addEventListener("scanned", update);
    return () => {
      clearInterval(timer);
      window.removeEventListener("scanned", update);
    };
  }, [slotId]);
  return <p className={styles.count}><strong>{count.arrived}</strong> of {count.sold} arrived</p>;
}

export function Scanner({ slotId }: { slotId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Shown>();
  const [typed, setTyped] = useState("");
  const next = useRef<HTMLButtonElement>(null);
  const working = useRef(false); // set at once, so one ticket can't be sent twice between renders

  const check = useCallback(
    async (code: string) => {
      if (working.current) return;
      working.current = true;
      setBusy(true);
      let result: Shown;
      try {
        const res = await fetch(`/api/gate/${slotId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
          signal: AbortSignal.timeout(10_000), // weak signal: say so rather than leave the guest standing there
        });
        if (res.status === 401) return router.push("/login");
        if (!res.ok) throw new Error(`Status ${res.status}`);
        result = await res.json();
      } catch {
        result = { outcome: "offline" };
      }
      if (result.outcome === "enter") setTyped("");
      navigator.vibrate?.(result.outcome === "enter" ? 80 : [120, 80, 120]);
      setShown(result);
      setBusy(false);
      window.dispatchEvent(new Event("scanned"));
    },
    [slotId, router],
  );

  useEffect(() => {
    if (shown) next.current?.focus();
  }, [shown]);

  const result = shown && describe(shown);
  return (
    <>
      <div className={styles.view}>
        <Camera paused={busy || !!shown} onCode={check} />
        {busy && <p className={styles.checking}>Checking...</p>}
        <div role="alert">
          {result && (
            <div className={styles.result} data-tone={result.tone}>
              <strong>{result.title}</strong>
              {result.lines.map((l) => <p key={l}>{l}</p>)}
              <button
                ref={next}
                type="button"
                onClick={() => {
                  working.current = false;
                  setShown(undefined);
                }}
              >
                Scan next
              </button>
            </div>
          )}
        </div>
      </div>
      <form
        className={styles.typed}
        onSubmit={(e) => {
          e.preventDefault();
          if (typed.trim()) check(typed);
        }}
      >
        <label className="field">
          <span>Or type the code under the QR</span>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={40} />
        </label>
        <button type="submit" className="btn solid sm" disabled={busy || !!shown || !typed.trim()}>Check</button>
      </form>
    </>
  );
}
