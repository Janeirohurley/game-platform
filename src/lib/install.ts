"use client";

import { useSyncExternalStore } from "react";

/** Only Chrome and its family have it: TypeScript does not know it. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** `prompt`: the browser asks by itself. `ios`, `menu`: the player does it in the menus of the browser. */
export type InstallWay = "prompt" | "ios" | "menu";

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

/** How this browser installs the site. Null: already installed, or it cannot. */
export function installWay(): InstallWay | null {
  if (installed || !matchMedia("(display-mode: browser)").matches) return null;
  if (waiting) return "prompt";
  const { userAgent, maxTouchPoints } = navigator;
  // An iPad says it is a Mac.
  if (/iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes("Macintosh") && maxTouchPoints > 1)) return "ios";
  return /Android.*Firefox/.test(userAgent) ? "menu" : null;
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
