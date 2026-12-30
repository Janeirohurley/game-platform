import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False on the server and for the first render of the browser, which must be
 * the same. For what only the browser knows, such as the live session.
 */
export const useHydrated = () =>
  useSyncExternalStore(subscribe, () => true, () => false);
