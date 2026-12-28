"use client";

import { useEffect, useState } from "react";

/** A small choice this browser keeps for itself, like rows on a page. Undefined until it has been read. Pass functions that never change. */
export function useStored<X>(load: () => X, save: (x: X) => void) {
  const [value, setValue] = useState<X>();
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only known after hydration
    setValue(load());
  }, [load]);
  return [value, (x: X) => { save(x); setValue(x); }] as const;
}
