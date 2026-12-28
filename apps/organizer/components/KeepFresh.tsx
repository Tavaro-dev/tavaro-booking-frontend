"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Loads new bookings, arrivals and time left every half minute, and on coming back to the tab. It waits while a pop-up is open, so nothing being typed is disturbed. */
export function KeepFresh() {
  const router = useRouter();
  useEffect(() => {
    const look = () => { if (!document.hidden && !document.querySelector("dialog[open]")) router.refresh(); };
    const timer = setInterval(look, 30_000);
    document.addEventListener("visibilitychange", look);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", look); };
  }, [router]);
  return null;
}
