"use client";

import { createContext, useState } from "react";
import { Box } from "lucide-react";

import type { FrameAction } from "@/components/game-frame/game-frame";
import { useDesk } from "@/components/game-frame/use-desk";
import { useStoredText, writeText } from "@/lib/games/stored-text";

import styles from "./components/chess.module.css";

const KEY = "arena:chess:view";

/** For the frame: the 3D table fills the window, the board from above does not. */
export const In3D = createContext(false);

/**
 * Which view is shown. A computer starts in 3D, a phone from above; the
 * choice of the player comes first and stays on the device.
 */
export function useChessView() {
  const desk = useDesk();
  const chosen = useStoredText(KEY);
  /** This browser cannot show the 3D: from above, until it is asked again. */
  const [failed, setFailed] = useState(false);
  const in3D = !failed && (chosen ? chosen === "3d" : desk);

  const choose = (next: "3d" | "top") => {
    setFailed(false);
    writeText(KEY, next);
  };

  return {
    in3D,
    failed,
    onFail: () => setFailed(true),
    choice: <ViewChoice in3D={in3D} onChoose={choose} />,
    /** On a computer, straight from the bar. */
    actions: desk
      ? [
          {
            label: in3D ? "D’en haut" : "Vue 3D",
            icon: Box,
            onClick: () => choose(in3D ? "top" : "3d"),
          } satisfies FrameAction,
        ]
      : [],
  };
}

function ViewChoice({
  in3D,
  onChoose,
}: {
  in3D: boolean;
  onChoose: (view: "3d" | "top") => void;
}) {
  return (
    <fieldset className={styles.vues}>
      <legend>La vue</legend>
      <div>
        {(
          [
            ["top", "D’en haut", "légère"],
            ["3d", "En 3D", "20 Mo à charger"],
          ] as const
        ).map(([view, name, weight]) => (
          <button
            key={view}
            type="button"
            aria-pressed={in3D === (view === "3d")}
            onClick={() => onChoose(view)}
            className={styles.vue}
          >
            {name}
            <small>{weight}</small>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
