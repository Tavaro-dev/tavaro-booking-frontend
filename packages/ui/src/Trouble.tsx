"use client";

import { useEffect } from "react";

/** Shown in place of a page that couldn't load, most often because the booking system is away. It keeps trying by itself. */
export default function Trouble({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  useEffect(() => {
    const timer = setInterval(retry, 10_000);
    return () => clearInterval(timer);
  }, [retry]);
  return (
    <div role="alert">
      <h1 className="display-3">We can&apos;t reach the booking system.</h1>
      <p className="lede">Your events and bookings are safe. This page tries again every few seconds.</p>
      <div className="step-actions"><button type="button" className="btn solid" onClick={() => retry()}>Try again</button></div>
    </div>
  );
}
