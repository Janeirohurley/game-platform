"use client";

import { useEffect, useState } from "react";

import type { Launch } from "@/lib/games/setup";

/**
 * Passes the choices of "Prépare ta partie" to the game page.
 *
 * Read once, never through the URL: a reload, the back button or a shared
 * link must not open a second table or restart a game.
 */

const key = (slug: string) => `arena:${slug}:launch`;

/** Used alone when the browser refuses storage. */
const memory = new Map<string, Launch>();

export function saveLaunch(slug: string, launch: Launch): void {
  memory.set(slug, launch);
  try {
    sessionStorage.setItem(key(slug), JSON.stringify(launch));
  } catch {
    // `memory` survives the navigation inside the site.
  }
}

export function readLaunch(slug: string): Launch | null {
  const launch = memory.get(slug);
  if (launch) return launch;
  try {
    return JSON.parse(sessionStorage.getItem(key(slug)) ?? "null");
  } catch {
    return null;
  }
}

export function clearLaunch(slug: string): void {
  memory.delete(slug);
  try {
    sessionStorage.removeItem(key(slug));
  } catch {
    // Nothing was stored.
  }
}

/**
 * The choices a local game starts with, or null after a reload: the game
 * then resumes its save, or shows `BackToSetup`.
 */
export function useLocalLaunch(slug: string): Launch | null {
  const [launch] = useState(() => readLaunch(slug));
  // In an effect: Strict Mode runs the initializer twice.
  useEffect(() => clearLaunch(slug), [slug]);
  return launch?.way === "online" ? null : launch;
}
