"use client";

import { useEffect } from "react";
import { Notice, Page } from "@/components/Layout";

export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <Page>
      <Notice title="Something went wrong." actions={<button type="button" className="btn solid" onClick={() => retry()}>Try Again</button>}>
        If you were paying, your payment is safe: open your booking page again to check it.
      </Notice>
    </Page>
  );
}
