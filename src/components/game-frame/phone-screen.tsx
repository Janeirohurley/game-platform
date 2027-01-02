"use client";

import { useEffect, useState } from "react";

import { useMedia } from "@/games/ikibuguzo/use-media";

import { CardButton, FrameCard } from "./frame-card";

/** TypeScript does not know it: Safari has not got it. */
type Turnable = ScreenOrientation & { lock?: (way: "landscape") => Promise<void> };

const isPhone = () =>
  matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600;
const canTurn = () =>
  document.fullscreenEnabled && typeof (screen.orientation as Turnable | undefined)?.lock === "function";

/** Where somebody writes, the phone keeps its own gestures. */
const isWriting = ({ target }: Event) =>
  target instanceof Element && target.closest("input, textarea") !== null;

/** Going from one game to the next keeps the whole screen. */
const LEAVE_MS = 1_000;
let leaving = 0;

/**
 * While a game is open: the screen never goes to sleep, and on a phone the game takes all of it.
 * A browser only gives the whole screen after a touch: without one yet, the next touch does it.
 * Nothing is selected by a long press either: see `data-jeu` in `globals.css`.
 * `landscape`: this game is played with the phone lying down.
 */
export function PhoneScreen({ landscape = false }: { landscape?: boolean }) {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let gone = false;
    // The browser takes it back each time the page is hidden.
    const stayAwake = async () => {
      if (document.hidden || (lock && !lock.released)) return;
      const next = await navigator.wakeLock?.request("screen").catch(() => undefined);
      if (gone || (lock && !lock.released)) void next?.release();
      else lock = next;
    };
    void stayAwake();
    document.addEventListener("visibilitychange", stayAwake);
    // Refused at first, on a low battery for instance: asked again.
    window.addEventListener("pointerup", stayAwake);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", stayAwake);
      window.removeEventListener("pointerup", stayAwake);
      void lock?.release();
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.jeu = "";
    // « Copier », « Enregistrer l’image » : a finger that stays on the game asks for nothing.
    const noMenu = (event: Event) => {
      if (isPhone() && !isWriting(event)) event.preventDefault();
    };
    document.addEventListener("contextmenu", noMenu);
    return () => {
      delete root.dataset.jeu;
      document.removeEventListener("contextmenu", noMenu);
    };
  }, []);

  const upright = useMedia("(orientation: portrait)");
  /** What was last asked of the phone, once it has answered: before, nothing is asked of the player. */
  const [asked, setAsked] = useState<boolean | null>(null);
  const [asIs, setAsIs] = useState(false);

  // A match that starts at a table already on the whole screen only turns it.
  useEffect(() => {
    if (!isPhone()) return;
    const takeScreen = async () => {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
      }
      const orientation = screen.orientation as Turnable | undefined;
      if (landscape) await orientation?.lock?.("landscape").catch(() => {});
      else orientation?.unlock?.();
    };
    const ask = () => void takeScreen().then(() => setAsked(landscape));
    const touched = (event: Event) => {
      // Somebody writes in the chat: the keyboard stays.
      if (!document.fullscreenElement && !isWriting(event)) ask();
    };
    ask();
    window.addEventListener("pointerup", touched);
    return () => window.removeEventListener("pointerup", touched);
  }, [landscape]);

  useEffect(() => {
    clearTimeout(leaving);
    return () => {
      if (!isPhone()) return;
      leaving = window.setTimeout(() => {
        screen.orientation?.unlock?.();
        if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
      }, LEAVE_MS);
    };
  }, []);

  if (!landscape || !upright || !asked || asIs) return null;
  return (
    <FrameCard
      title="Tourne ton téléphone"
      actions={
        <CardButton main onClick={() => setAsIs(true)}>
          {canTurn() ? "Tourner l’écran" : "Jouer comme ça"}
        </CardButton>
      }
    >
      Ce jeu se joue avec le téléphone couché.
    </FrameCard>
  );
}
