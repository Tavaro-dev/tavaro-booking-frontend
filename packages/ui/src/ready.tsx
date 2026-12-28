import { useSyncExternalStore } from "react";

const never = () => () => {};
/** False on the server and until the page can be used, then true. */
export const useReady = () => useSyncExternalStore(never, () => true, () => false);
