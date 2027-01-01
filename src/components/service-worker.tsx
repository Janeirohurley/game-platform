"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Time for the page itself: the others come after it. */
const AFTER_MS = 3_000;

/** Not during a match, not for those who have another space, not when data is counted. */
function mayPrepare() {
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
  if (connection?.saveData || connection?.effectiveType?.includes("2g")) return false;
  return !/^\/(admin|agent)(\/|$)|^\/games\/[^/]+\/(play|join|local)/.test(location.pathname);
}

/** Keeps the site on the device (see public/sw.js). Not in development, where files change all the time. */
export function ServiceWorker() {
  const router = useRouter();

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const { serviceWorker } = navigator;
    if (process.env.NODE_ENV !== "production") {
      // Left by a built site opened on the same address.
      void serviceWorker.getRegistrations().then((all) => all.forEach((one) => void one.unregister()));
      return;
    }
    const onMessage = ({ data }: MessageEvent) => {
      if (data === "changed") router.refresh();
    };
    serviceWorker.addEventListener("message", onMessage);
    // Messages wait for this when the listener is not set with `onmessage`.
    serviceWorker.startMessages();
    serviceWorker.controller?.postMessage("is-it-fresh");
    serviceWorker.register("/sw.js").catch((error: unknown) => console.error("[sw]", error));
    const timer = setTimeout(() => {
      if (!mayPrepare()) return;
      void serviceWorker.ready.then(({ active }) => active?.postMessage("prepare"));
    }, AFTER_MS);
    return () => {
      clearTimeout(timer);
      serviceWorker.removeEventListener("message", onMessage);
    };
  }, [router]);

  return null;
}
