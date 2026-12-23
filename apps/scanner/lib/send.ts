/** A plain request to the gate's API. Throws when there is no signal or the server refuses; signed out goes to sign in. */
export async function send<T>(method: "POST" | "PUT", url: string, body: object): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000), // weak signal: say so rather than leave the guest standing there
  });
  if (res.status === 401) {
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- /login leaves for the organizer, another site
    location.assign("/login");
    return new Promise(() => {}); // the page is leaving
  }
  if (!res.ok) throw new Error(`Status ${res.status}`);
  return res.json();
}

/** Lets tickets in, or undoes it, and tells the count. Returns the tickets that changed. */
export async function setArrived(slotId: string, tickets: string[], arrived: boolean): Promise<string[]> {
  const changed = await send<string[]>("PUT", `/api/gate/${slotId}/guests`, { tickets, arrived });
  window.dispatchEvent(new Event("scanned"));
  return changed;
}
