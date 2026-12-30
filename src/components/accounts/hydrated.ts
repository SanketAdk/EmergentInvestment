import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * False until React runs in the browser. A form sent before that is a plain
 * page load, and refreshing its answer would send it again. For a form that
 * makes a password, that would mean making another one.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(never, () => true, () => false);
}
