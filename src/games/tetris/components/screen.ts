"use client";

import { useStoredText, writeText } from "@/lib/games/stored-text";

const HAND_KEY = "arena:tetris:hand";

/** « Tourner » sous le pouce gauche, gardé sur cet appareil. */
export function useLeftHand() {
  const leftHanded = useStoredText(HAND_KEY) === "left";
  return {
    leftHanded,
    label: leftHanded ? "Tourner à droite" : "Tourner à gauche",
    toggle: () => writeText(HAND_KEY, leftHanded ? "right" : "left"),
  };
}

/** Les confettis de ce jeu. */
export const CONFETTI = ["#ffd54a", "#4652f3", "#e23a2b", "#12a35a", "#fffdf7"];
