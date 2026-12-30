"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";

import { isPageKey } from "@/components/game-frame/keys";

import { glide } from "./court";
import type { Effects } from "./effects";
import { PADDLE_RANGE } from "./engine/constants";

/** Longer than this, the button is held: every shot is a power shot. */
const SHORT_PRESS_MS = 250;
/** What the keys move at each frame. */
const KEY_STEP = 6 / 120;

/** What belongs to the page, and never moves the paddle. */
const PAGE = "button, a, input, textarea, section, dialog, [popover]";

export interface Controls {
  /** The next shot is a power shot. */
  armed: boolean;
  /** For the round button. */
  press: (event: PointerEvent<HTMLButtonElement>) => void;
  tap: () => void;
}

/**
 * The hands of the player. Mouse: the paddle follows it, a click serves and
 * hits hard while held. Finger: it slides, and nothing else; the round button
 * serves and hits hard. The functions must be stable; x goes to the right of
 * the reader.
 */
export function useControls({
  court,
  effects,
  mustServe,
  serve,
  setPower,
  aim,
  nudge,
  onPause,
}: {
  /** Anything inside the frame: the whole window listens. */
  court: RefObject<HTMLElement | null>;
  effects: Effects;
  mustServe: () => boolean;
  serve: () => void;
  setPower: (on: boolean) => void;
  aim: (x: number) => void;
  nudge: (dx: number) => void;
  /** Keys P and Escape. */
  onPause?: () => void;
}): Controls {
  const [armed, setArmed] = useState(false);
  const holding = useRef({
    mouse: false,
    space: false,
    button: null as { id: number; since: number } | null,
  });

  const power = useCallback(
    (on: boolean) => {
      setPower(on);
      setArmed(on);
    },
    [setPower],
  );
  const release = useCallback(() => {
    const { mouse, space, button } = holding.current;
    if (!mouse && !space && !button) power(false);
  }, [power]);

  useEffect(() => effects.whenSpent(release), [effects, release]);

  useEffect(() => {
    const main = court.current?.closest("main");
    if (!main) return;
    const hands = holding.current;
    const keys = new Set<string>();
    let finger: number | null = null;
    let last = 0;
    let frame = 0;

    const isFree = ({ target }: Event) =>
      target instanceof Element && !target.closest(PAGE);
    const follow = (event: globalThis.PointerEvent) => {
      const { left, width } = main.getBoundingClientRect();
      if (width > 0) aim((((event.clientX - left) / width) * 2 - 1) * PADDLE_RANGE);
    };
    const dropMouse = () => {
      if (!hands.mouse) return;
      hands.mouse = false;
      release();
    };

    const down = (event: globalThis.PointerEvent) => {
      if (!isFree(event) || event.button > 0) return;
      if (event.pointerType === "mouse") {
        follow(event);
        hands.mouse = true;
        power(true);
        serve();
      } else if (finger === null || event.isPrimary) {
        finger = event.pointerId;
        last = event.clientX;
      }
    };
    const move = (event: globalThis.PointerEvent) => {
      if (event.pointerType === "mouse") {
        if (isFree(event)) follow(event);
        else dropMouse();
      } else if (event.pointerId === finger) {
        nudge(glide(event.clientX - last, main.clientWidth));
        last = event.clientX;
      }
    };
    // On the window: the button may be gone when the finger leaves it.
    const up = (event: globalThis.PointerEvent) => {
      if (event.pointerId === finger) finger = null;
      if (event.pointerId === hands.button?.id) {
        const held = Date.now() - hands.button.since > SHORT_PRESS_MS;
        hands.button = null;
        if (held || event.type === "pointercancel") release();
      }
      if (event.pointerType === "mouse") dropMouse();
    };
    const menu = (event: Event) => {
      if (finger !== null) event.preventDefault();
    };

    const keyDown = (event: KeyboardEvent) => {
      if (isPageKey(event)) return;
      const key = event.key.toLowerCase();
      if (key === " " || key === "spacebar") {
        event.preventDefault();
        serve();
        hands.space = true;
        power(true);
      } else if (key === "p" || key === "escape") {
        onPause?.();
      } else if (["a", "d", "arrowleft", "arrowright"].includes(key)) {
        keys.add(key);
      }
    };
    const keyUp = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      keys.delete(key);
      if (key === " " || key === "spacebar") {
        hands.space = false;
        release();
      }
    };

    // A call, another tab: nothing stays pressed.
    const letGo = () => {
      keys.clear();
      finger = null;
      hands.mouse = hands.space = false;
      hands.button = null;
      release();
    };

    const step = () => {
      frame = requestAnimationFrame(step);
      if (keys.has("a") || keys.has("arrowleft")) nudge(-KEY_STEP);
      if (keys.has("d") || keys.has("arrowright")) nudge(KEY_STEP);
    };
    frame = requestAnimationFrame(step);

    main.addEventListener("pointerdown", down);
    main.addEventListener("pointermove", move);
    main.addEventListener("pointerleave", dropMouse);
    main.addEventListener("contextmenu", menu);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", letGo);
    document.addEventListener("visibilitychange", letGo);
    return () => {
      cancelAnimationFrame(frame);
      main.removeEventListener("pointerdown", down);
      main.removeEventListener("pointermove", move);
      main.removeEventListener("pointerleave", dropMouse);
      main.removeEventListener("contextmenu", menu);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", letGo);
      document.removeEventListener("visibilitychange", letGo);
    };
  }, [court, power, release, serve, aim, nudge, onPause]);

  const press = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      if (event.button > 0) return;
      // The keyboard stays with the game.
      event.preventDefault();
      if (mustServe()) return serve();
      holding.current.button = { id: event.pointerId, since: Date.now() };
      power(true);
      // The finger may slide out of the button without letting go.
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [mustServe, serve, power],
  );

  const tap = useCallback(() => {
    if (mustServe()) serve();
    else power(true);
  }, [mustServe, serve, power]);

  return { armed, press, tap };
}
