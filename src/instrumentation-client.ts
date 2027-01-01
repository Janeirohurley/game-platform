import { begin, isBusy, pageAsked } from "@/lib/progress";

/** What starts this soon after a click was asked by it; the rest works in silence. */
const CLICK_MS = 1000;
let clickedAt = -Infinity;

for (const event of ["click", "submit"]) {
  window.addEventListener(event, () => (clickedAt = performance.now()), { capture: true, passive: true });
}

const send = window.fetch;
window.fetch = function (input: RequestInfo | URL, init?: RequestInit) {
  // The pages say it themselves (below); most of theirs are read ahead of any press.
  const page = String(input instanceof Request ? input.url : input).includes("_rsc=");
  if (page || (!isBusy() && performance.now() - clickedAt > CLICK_MS)) return send.call(window, input, init);
  const end = begin();
  const answer = send.call(window, input, init);
  answer.then(end, end);
  return answer;
} as typeof fetch;

// A whole new page: the old one stays on the screen until the first answer.
window.addEventListener("beforeunload", () => void begin());

export function onRouterTransitionStart(url: string) {
  const to = new URL(url, location.href);
  if (to.pathname + to.search !== location.pathname + location.search) pageAsked();
}
