/**
 * What the bar at the top of the page tells: something asked by a click is on
 * its way. Filled by instrumentation-client.ts, drawn by TopProgress.
 */
const LINGER_MS = 150;
/** A page which leads back to itself never says it is done. */
const CUTOFF_MS = 15_000;

let running = 0;
let busy = false;
let linger: ReturnType<typeof setTimeout> | undefined;
let leavePage: (() => void) | undefined;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (busy === next) return;
  busy = next;
  for (const listener of listeners) listener();
}

/** Something starts; the answer ends it, once. */
export function begin(): () => void {
  let ended = false;
  const end = () => {
    if (ended) return;
    ended = true;
    clearTimeout(cutoff);
    running -= 1;
    // Two requests in a row are one wait for whoever looks.
    if (running === 0) linger = setTimeout(() => set(false), LINGER_MS);
  };
  const cutoff = setTimeout(end, CUTOFF_MS);
  running += 1;
  clearTimeout(linger);
  set(true);
  return end;
}

export const isBusy = () => busy;

export function pageAsked() {
  leavePage?.();
  leavePage = begin();
}

export function pageShown() {
  leavePage?.();
  leavePage = undefined;
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
