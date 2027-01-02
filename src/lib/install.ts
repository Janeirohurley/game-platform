"use client";

import { useSyncExternalStore } from "react";

/** Only Chrome and its family have it: TypeScript does not know it. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** `prompt`: the browser installs the site by itself. `page`: /application says how to do it. */
export type InstallWay = "prompt" | "page";

let waiting: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

// As soon as the file is read: the browser says it once, and may be quicker than the page.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // No bar of the browser over a game: the site proposes it in its own place.
    event.preventDefault();
    waiting = event as InstallPromptEvent;
    tell();
  });
  window.addEventListener("appinstalled", () => {
    waiting = null;
    installed = true;
    tell();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Null in the application, the one of the APK as well as the one of the browser. */
export function installWay(): InstallWay | null {
  if (installed || !matchMedia("(display-mode: browser)").matches) return null;
  return waiting ? "prompt" : "page";
}

export const useInstallWay = () => useSyncExternalStore(subscribe, installWay, () => null);

/** True when the player said yes. The browser lets the question be asked once. */
export async function askInstall(): Promise<boolean> {
  const event = waiting;
  if (!event) return false;
  waiting = null;
  const { outcome } = await event.prompt();
  tell();
  return outcome === "accepted";
}
