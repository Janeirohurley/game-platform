"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { isBusy, pageShown, subscribe } from "@/lib/progress";
import styles from "./top-progress.module.css";

/** A line at the top of every page, from the click to the answer. */
export function TopProgress() {
  const path = usePathname();
  const search = useSearchParams().toString();
  const busy = useSyncExternalStore(subscribe, isBusy, () => false);

  useEffect(pageShown, [path, search]);

  return (
    <div
      role="progressbar"
      aria-label="Chargement"
      aria-hidden={!busy}
      data-busy={busy}
      className={styles.bar}
    />
  );
}
