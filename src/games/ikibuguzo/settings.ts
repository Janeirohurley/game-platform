"use client";

import { useStoredText, writeText } from "@/lib/games/stored-text";

/** Kept on this device, for every game of ikibuguzo. */
export type Setting = "numbers" | "landing";

const key = (setting: Setting) => `arena:ikibuguzo:${setting}`;

export type Settings = Record<Setting, boolean>;

export function useSettings(): Settings {
  return {
    numbers: useStoredText(key("numbers")) !== "non",
    landing: useStoredText(key("landing")) !== "non",
  };
}

export const setSetting = (setting: Setting, on: boolean) =>
  writeText(key(setting), on ? "oui" : "non");
