"use client";

import { useEffect, useRef, type ReactNode } from "react";

import s from "./dossier.module.css";

/** On a phone the tabs are wider than the screen: the open one comes to the middle. */
export function TabsBar({ open, children }: { open: string; children: ReactNode }) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const bar = nav.current;
    const tab = bar?.querySelector<HTMLElement>("[aria-current]");
    if (bar && tab) bar.scrollLeft = tab.offsetLeft - bar.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2;
  }, [open]);
  return (
    <nav ref={nav} className={s.tabs} aria-label="Dossier">
      {children}
    </nav>
  );
}
