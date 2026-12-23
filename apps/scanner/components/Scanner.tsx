"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { CheckIn } from "@tavaro/core/gate";
import { formatTime, formatWhen } from "@tavaro/ui/format";
import { loadReader, readQr } from "@/lib/read";
import { send, setArrived } from "@/lib/send";
import styles from "./gate.module.css";

type Entered = Extract<CheckIn, { outcome: "enter" }>;
/** `tickets` are the ones this screen let in, which Undo takes back. */
type Shown = CheckIn | { outcome: "offline" } | { outcome: "undone" } | { outcome: "group"; guest: string; tickets: string[]; missed: number };
type Tone = "good" | "warn" | "bad";

const ago = (s: number) => (s < 5 ? "just now" : s < 90 ? `${s} seconds ago` : s < 5400 ? `${Math.round(s / 60)} minutes ago` : `${Math.round(s / 3600)} hours ago`);

function describe(r: Shown): { tone: Tone; title: string; lines: string[] } {
  switch (r.outcome) {
    case "enter":
      return { tone: "good", title: "Let in", lines: [r.guest, `${r.ticket} · guest ${r.position} of ${r.of}`, ...(r.section ? [r.section] : []), ...(r.extras.length ? [`Add-ons for this booking: ${r.extras.map((x) => `${x.name} (${x.count})`).join(", ")}`] : [])] };
    case "group":
      return { tone: "good", title: `${r.tickets.length} let in`, lines: [r.guest, ...(r.missed ? [`${r.missed} more were already in, or the booking was cancelled. See Guests.`] : [])] };
    case "undone":
      return { tone: "warn", title: "Undone", lines: ["What you just did was taken back. Scan the ticket again when the guest comes in."] };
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

/** The phone's own light, where the browser offers it. TypeScript doesn't know about it yet. */
type Light = { torch?: boolean };

/** Shows the camera and calls `onCode` with each QR it reads, until `paused`. `skip` is the ticket just let in, ignored until it is taken away. */
function Camera({ active, paused, skip, onCode }: { active: boolean; paused: boolean; skip: React.RefObject<string>; onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState("");
  const [visible, setVisible] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [track, setTrack] = useState<MediaStreamTrack>(); // only when it has a light
  const [lit, setLit] = useState(false);

  // Phones stop the camera when the screen locks or another app opens, so it is started afresh on return.
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    if (!visible || !active) return;
    let stopped = false;
    let stream: MediaStream | undefined;
    let lock: WakeLockSentinel | undefined;
    const reader = loadReader().then(() => true, () => false); // both at once, as each takes a moment
    (async () => {
      try {
        if (!navigator.mediaDevices) throw new Error("no camera");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } });
        if (stopped || !video.current) return stream.getTracks().forEach((t) => t.stop());
        video.current.srcObject = stream;
        await video.current.play();
        const loaded = await reader;
        if (stopped) return;
        setProblem(loaded ? "" : "The QR reader didn't load. Check the signal and try again, or type the code below.");
        const [camera] = stream.getVideoTracks();
        if ((camera.getCapabilities?.() as Light | undefined)?.torch) setTrack(camera);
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
      setTrack(undefined); // the light goes out with the camera
      setLit(false);
      stream?.getTracks().forEach((t) => t.stop());
      lock?.release();
    };
  }, [visible, active, attempt]);

  useEffect(() => {
    if (paused) return;
    let stopped = false;
    let timer = 0;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    let seen = performance.now(); // when the ticket just let in was last in view
    const look = async () => {
      const v = video.current;
      // the menu covers the result, so a scan now would go unseen
      if (v && v.readyState >= 2 && v.videoWidth && !document.querySelector("dialog[open]")) {
        // The middle square, as shown on screen.
        const side = Math.min(v.videoWidth, v.videoHeight);
        canvas.width = canvas.height = Math.min(side, 720);
        context.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
        const found = await readQr(context.getImageData(0, 0, canvas.width, canvas.height)).catch(() => ""); // not loaded: the camera effect says so
        if (stopped) return;
        if (skip.current) {
          if (found === skip.current) seen = performance.now();
          else if (performance.now() - seen > 1000) skip.current = ""; // a single blurred look isn't the ticket leaving
        }
        if (found && found !== skip.current) return onCode(found);
      }
      timer = window.setTimeout(look, 40); // after each look, so a slow phone never falls behind
    };
    look();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [paused, skip, onCode]);

  return (
    <>
      <video ref={video} playsInline muted className={styles.video} aria-label="Camera view" />
      {!problem && <span className={styles.frame} aria-hidden="true" />}
      {track && !paused && (
        <button
          type="button"
          className={styles.light}
          aria-pressed={lit}
          onClick={() => track.applyConstraints({ advanced: [{ torch: !lit } as MediaTrackConstraintSet] }).then(() => setLit(!lit), () => setTrack(undefined))}
        >
          {lit ? "Light off" : "Light on"}
        </button>
      )}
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
export function Count({ slotId, ...start }: { slotId: string; arrived: number; sold: number; listArrived: number; listed: number }) {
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
    let closed = false;
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const connect = () => {
      if (closed) return;
      const proto = location.protocol === "https:" ? "wss" : "ws";
      socket = new WebSocket(`${proto}://${location.host}/api/gate/${slotId}/live`);
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(String(event.data)) as { type?: string; arrived?: number; sold?: number; listed?: number; listArrived?: number };
          if (message.type === "count" && typeof message.arrived === "number" && typeof message.sold === "number") {
            setCount({
              arrived: message.arrived,
              sold: message.sold,
              listed: message.listed ?? 0,
              listArrived: message.listArrived ?? 0,
            });
          }
          if (message.type === "arrivals") window.dispatchEvent(new Event("gate-arrivals"));
        } catch {}
      };
      socket.onclose = () => {
        if (!closed) retry = setTimeout(connect, 2_000);
      };
    };
    connect();
    return () => {
      closed = true;
      clearInterval(timer);
      if (retry) clearTimeout(retry);
      window.removeEventListener("scanned", update);
      socket?.close();
    };
  }, [slotId]);
  return (
    <div className={styles.count}>
      <p><strong>{count.arrived}</strong> of {count.sold} arrived</p>
      {count.listed > 0 && <p>and {count.listArrived} of {count.listed} from guest lists</p>}
    </div>
  );
}

export function Scanner({ slotId, active }: { slotId: string; active: boolean }) {
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<Shown>();
  const [problem, setProblem] = useState("");
  const [typed, setTyped] = useState("");
  const [ready, setReady] = useState(false); // a plain "Let in" is showing, and the next ticket may already be scanned
  const next = useRef<HTMLButtonElement>(null);
  const skip = useRef("");
  const working = useRef(false); // set at once, so one ticket can't be sent twice between renders

  const check = useCallback(
    async (code: string) => {
      if (working.current) return;
      working.current = true;
      setBusy(true);
      setReady(false);
      setShown(undefined); // the last guest's green must never stand for this one
      let result: Shown;
      try {
        result = await send<CheckIn>("POST", `/api/gate/${slotId}`, { code });
      } catch {
        result = { outcome: "offline" };
      }
      if (result.outcome === "enter") {
        setTyped("");
        skip.current = code;
      }
      navigator.vibrate?.(result.outcome === "enter" ? 80 : [120, 80, 120]);
      setShown(result);
      setBusy(false);
      window.dispatchEvent(new Event("scanned"));
    },
    [slotId],
  );

  useEffect(() => {
    if (shown) next.current?.focus();
  }, [shown]);

  const scanNext = useCallback(() => {
    setProblem("");
    working.current = false;
    setReady(false);
    setShown(undefined);
  }, []);

  // A plain entry needs no tap. One with a group, a section or add-ons waits, as there is something to do or say.
  const plain = shown?.outcome === "enter" && !shown.others.length && !shown.section && !shown.extras.length;
  useEffect(() => {
    if (!plain || busy || problem) return;
    const early = setTimeout(() => {
      working.current = false;
      setReady(true);
    }, 700);
    const timer = setTimeout(scanNext, 3000);
    return () => {
      clearTimeout(early);
      clearTimeout(timer);
    };
  }, [plain, busy, problem, scanNext]);

  /** Changes entries from the result, which stays up if there is no signal. */
  const change = async (tickets: string[], arrived: boolean, then: (changed: string[]) => Shown) => {
    setBusy(true);
    setProblem("");
    try {
      setShown(then(await setArrived(slotId, tickets, arrived)));
    } catch {
      setProblem("That wasn't saved. Check the signal, then tap again.");
    }
    setBusy(false);
  };
  const letInRest = (r: Entered) => change(r.others, true, (changed) => ({ outcome: "group", guest: r.guest, tickets: [r.id, ...changed], missed: r.others.length - changed.length }));
  const toUndo = shown?.outcome === "enter" && shown.id ? [shown.id] : shown?.outcome === "group" ? shown.tickets : [];

  const result = shown && describe(shown);
  return (
    <>
      <div className={styles.view}>
        <Camera active={active} paused={!active || busy || (!!shown && !(plain && ready && !problem))} skip={skip} onCode={check} />
        {busy && !shown && <p className={styles.checking}>Checking...</p>}
        <div role="alert">
          {result && (
            <div className={styles.result} data-tone={result.tone}>
              <strong>{result.title}</strong>
              {result.lines.map((l) => <p key={l}>{l}</p>)}
              {problem && <p className={styles.unsaved}>{problem}</p>}
              {shown.outcome === "enter" && shown.others.length > 0 && (
                <button type="button" data-main="" disabled={busy} onClick={() => letInRest(shown)}>
                  {shown.others.length === 1 ? "Let in the other guest" : `Let in the other ${shown.others.length}`}
                </button>
              )}
              <button
                ref={next}
                type="button"
                disabled={busy}
                onClick={scanNext}
              >
                Scan next
              </button>
              {toUndo.length > 0 && (
                <button type="button" className={styles.undo} disabled={busy} onClick={() => change(toUndo, false, () => {
                  skip.current = "";
                  return { outcome: "undone" };
                })}>
                  {toUndo.length > 1 ? `Undo all ${toUndo.length}` : "Undo"}
                </button>
              )}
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
