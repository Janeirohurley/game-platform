import { doubtConnection } from "@/lib/connection";
import { begin, isBusy, pageAsked } from "@/lib/progress";

/** What starts this soon after a click was asked by it; the rest works in silence. */
const CLICK_MS = 1000;
let clickedAt = -Infinity;

for (const event of ["click", "submit"]) {
  window.addEventListener(event, () => (clickedAt = performance.now()), { capture: true, passive: true });
}

/** What the door of the site says when nobody is behind it. */
const GATEWAY = new Set([502, 503, 504]);

/** The site only; a request that the page gave up says nothing. */
function watch(url: string, answer: Promise<Response>) {
  if (new URL(url, location.href).origin !== location.origin) return;
  answer.then(
    ({ status }) => GATEWAY.has(status) && doubtConnection(),
    (error: unknown) => (error as Error | null)?.name !== "AbortError" && doubtConnection(),
  );
}

const send = window.fetch;
window.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
  // The pages say it themselves (below); most of theirs are read ahead of any press.
  const url = String(input instanceof Request ? input.url : input);
  const answer = send.call(window, input, init);
  watch(url, answer);
  if (url.includes("_rsc=") || (!isBusy() && performance.now() - clickedAt > CLICK_MS)) return answer;
  const end = begin();
  answer.then(end, end);
  return answer;
} as typeof fetch;

// In the installed application, a long press on a link opens no menu of the browser.
window.addEventListener("contextmenu", (event) => {
  if (!matchMedia("(pointer: coarse) and (not (display-mode: browser))").matches) return;
  if (!(event.target instanceof Element && event.target.closest("input, textarea"))) event.preventDefault();
});

// A whole new page: the old one stays on the screen until the first answer.
window.addEventListener("beforeunload", () => void begin());

export function onRouterTransitionStart(url: string) {
  const to = new URL(url, location.href);
  if (to.pathname + to.search !== location.pathname + location.search) pageAsked();
}
