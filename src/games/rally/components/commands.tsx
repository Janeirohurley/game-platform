"use client";

import { useSyncExternalStore, type RefObject } from "react";
import { MoveHorizontal, Zap } from "lucide-react";

import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { giveKeysBack } from "@/components/game-frame/game-frame";
import { useStoredText, writeText } from "@/lib/games/stored-text";
import { cn } from "cn";

import type { Controls } from "../use-controls";
import styles from "./rally.module.css";

/** A big screen with a mouse: no touch commands. The same as in the styles. */
const MOUSE = "(min-width: 1024px) and (min-height: 521px) and (hover: hover)";

export const useMouseScreen = () =>
  useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(MOUSE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(MOUSE).matches,
    () => false,
  );

const HAND_KEY = "arena:rally:hand";

/** The round button on the left, kept on this device. */
export function useLeftHand() {
  const leftHanded = useStoredText(HAND_KEY) === "left";
  return {
    leftHanded,
    label: leftHanded ? "Bouton à droite" : "Bouton à gauche",
    toggle: () => writeText(HAND_KEY, leftHanded ? "right" : "left"),
  };
}

/** Under the table: the thumbs, or what the mouse and the keys do. */
export function Commands({
  controls: { armed, press, tap },
  cursor,
  mustServe,
  quiet,
  onServe,
  canPause,
}: {
  controls: Controls;
  cursor: RefObject<HTMLSpanElement | null>;
  mustServe: boolean;
  /** Nothing under the mouse: the ball is falling there. */
  quiet: boolean;
  onServe: () => void;
  canPause?: boolean;
}) {
  const mouse = useMouseScreen();

  if (mouse) {
    return (
      <div className={styles.souris}>
        {mustServe ? (
          <button
            type="button"
            onClick={(event) => {
              giveKeysBack(event);
              onServe();
            }}
            className={cn(BUTTON, BUTTON_YELLOW, "h-[62px] min-w-[340px] cursor-pointer px-6 text-[27px]")}
          >
            À toi de servir
          </button>
        ) : (
          !quiet && (
            <p className={styles.aide}>
              <span>
                <b>Souris</b> pour bouger
              </span>
              <span>
                <b>Clic tenu</b> pour frapper fort
              </span>
              {canPause && (
                <span>
                  <b>P</b> pour la pause
                </span>
              )}
            </p>
          )
        )}
      </div>
    );
  }

  const ready = armed && !mustServe;
  return (
    <div className={styles.commandes}>
      <div className={styles.glisse}>
        <p>Glisse pour bouger</p>
        <span aria-hidden className={styles.rail}>
          <span ref={cursor} className={styles.curseur}>
            <MoveHorizontal strokeWidth={2.4} className="size-6" />
          </span>
        </span>
      </div>
      <button
        type="button"
        aria-label={mustServe ? "Servir" : "Frapper fort"}
        aria-pressed={mustServe ? undefined : ready}
        onPointerDown={press}
        onClick={(event) => {
          // Without a finger: the keyboard or a screen reader.
          if (event.detail === 0) tap();
        }}
        onContextMenu={(event) => event.preventDefault()}
        className={cn(styles.frappe, mustServe && styles.servir, ready && styles.pret)}
      >
        <Zap aria-hidden strokeWidth={1} fill="currentColor" />
        <b>{mustServe ? "Servir" : ready ? "Prêt !" : "Fort"}</b>
      </button>
    </div>
  );
}
