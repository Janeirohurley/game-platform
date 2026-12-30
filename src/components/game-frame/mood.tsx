"use client";

import { useEffect, useRef, useState } from "react";

import { Choices } from "@/components/choices";
import { useStoredText, writeText } from "@/lib/games/stored-text";
import { effects, EFFECTS_KEY, pop } from "@/lib/game-effects";
import { playNow, SOUNDS, wakeSounds } from "@/lib/game-sounds";
import { useSoundMute } from "@/lib/use-sound-mute";

import styles from "./wooden-frame.module.css";

/** The canvas of `effects`, over the whole screen. It never takes a touch. */
export function EffectsCanvas() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => (canvas.current ? effects.start(canvas.current) : undefined), []);

  // The first touch wakes the sounds, wherever it is.
  useEffect(() => {
    const names = ["pointerdown", "touchend", "keydown"] as const;
    names.forEach((name) =>
      document.addEventListener(name, wakeSounds, { capture: true, passive: true }),
    );
    return () =>
      names.forEach((name) =>
        document.removeEventListener(name, wakeSounds, { capture: true }),
      );
  }, []);

  return <canvas ref={canvas} aria-hidden className={styles.effets} />;
}

const YES_NO = [
  { value: "oui", label: "Oui" },
  { value: "non", label: "Non" },
];

/** The two choices of every game: the sound of the site, and the effects. */
export function MoodChoices() {
  const { muted, setMuted } = useSoundMute();
  const moving = useStoredText(EFFECTS_KEY) !== "non";
  return (
    <div className="mt-3.5 grid grid-cols-2 gap-3.5 text-left text-[#14102b]">
      <Choices
        label="Sons du jeu"
        values={YES_NO}
        value={muted ? "non" : "oui"}
        onChange={(value) => setMuted(value === "non")}
      />
      <Choices
        label="Effets"
        values={YES_NO}
        value={moving ? "oui" : "non"}
        onChange={(value) => {
          writeText(EFFECTS_KEY, String(value));
          if (value === "non") effects.clear();
        }}
      />
    </div>
  );
}

/** Online there is no pause: the side of a button is chosen in « Réglages ». */
export function HandChoice({
  label,
  leftHanded,
  toggle,
}: {
  label: string;
  leftHanded: boolean;
  toggle: () => void;
}) {
  return (
    <div className="text-left text-[#14102b]">
      <Choices
        label={label}
        values={[
          { value: "left", label: "À gauche" },
          { value: "right", label: "À droite" },
        ]}
        value={leftHanded ? "left" : "right"}
        onChange={toggle}
      />
    </div>
  );
}

/** What the end feels like, for the reader. On a shared device it is always won. */
export interface EndMood {
  result: "won" | "lost" | "draw";
  /** The pictures that fall with the confetti. */
  images?: readonly string[];
  colors?: readonly string[];
  silent?: boolean;
}

const END_SOUNDS = { won: SOUNDS.match, lost: SOUNDS.lost, draw: SOUNDS.draw };

/** Rendered after the window of the end: it finds it open. */
export function Celebration({ mood }: { mood: EndMood }) {
  const [first] = useState(mood);

  useEffect(() => {
    const { result, images = [], colors, silent } = first;
    // In development React mounts twice: only the second one is played.
    const timer = window.setTimeout(() => {
      if (!silent) playNow(END_SOUNDS[result], 120);
      if (result !== "won") return;
      effects.rain(
        images.map((src) => Object.assign(new Image(), { src })),
        colors,
      );
      pop(document.querySelector("dialog[open] [data-end] [data-end]"), 1.16, 420, 120);
    });
    return () => window.clearTimeout(timer);
  }, [first]);

  return null;
}

/** The last move stays in sight this long before the window of the end. */
const END_MS = 900;

export function useEndSeen(over: boolean): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!over) return;
    const timer = window.setTimeout(() => setSeen(true), END_MS);
    return () => {
      window.clearTimeout(timer);
      setSeen(false);
    };
  }, [over]);
  return over && seen;
}

/** The seconds left of a turn. The last ten tick, for who must play. */
export function TurnClock({
  seconds,
  mine,
  className,
}: {
  seconds: number;
  mine?: boolean;
  className?: string;
}) {
  const clock = useRef<HTMLSpanElement>(null);
  const hurry = mine && seconds > 0 && seconds <= 10;

  useEffect(() => {
    if (!hurry) return;
    playNow(SOUNDS.tick);
    pop(clock.current, 1.14, 220);
  }, [hurry, seconds]);

  return (
    <span ref={clock} role="timer" aria-label={`${seconds} secondes`} className={className}>
      {seconds}
    </span>
  );
}
