"use client";

import { cn } from "cn";

import { pebbles } from "../labels";
import type { IkibuguzoTable, View } from "../table";
import styles from "./ikibuguzo.module.css";

const ARRANGEMENTS = [
  ["front", "4 devant"],
  ["everywhere", "2 partout"],
  ["random", "Au hasard"],
] as const;

/** The buttons under the board: what can be done now. */
export function Gestures({
  table,
  view,
  onChangeAgain,
}: {
  table: IkibuguzoTable;
  view: View;
  /** Online, while the other is not ready. */
  onChangeAgain?: () => void;
}) {
  const { phase, open, hand, oneByOne, showing, choice, round } = view;

  if (phase === "prep" && open) {
    return (
      <>
        <div className={styles.ligne}>
          <div role="group" aria-label="Comment poser" className={styles.deux}>
            {[false, true].map((one) => (
              <button
                key={String(one)}
                type="button"
                aria-pressed={oneByOne === one}
                onClick={() => table.setOneByOne(one)}
              >
                {one ? "Un par un" : "Tout"}
              </button>
            ))}
          </div>
          {ARRANGEMENTS.map(([how, label]) => (
            <button
              key={how}
              type="button"
              className={styles.ranger}
              onClick={() => table.arrange(how)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className={styles.ligne}>
          <button
            type="button"
            disabled={hand !== null}
            className={cn(styles.bouton, styles.jaune)}
            onClick={() => table.ready()}
          >
            {!hand
              ? "Je suis prêt"
              : hand.ids.length > 1
                ? "Pose tes cailloux"
                : "Pose ton caillou"}
          </button>
        </div>
      </>
    );
  }
  if (phase === "ready" && onChangeAgain) {
    return (
      <div className={styles.ligne}>
        <button
          type="button"
          className={cn(styles.bouton, styles.verre)}
          onClick={onChangeAgain}
        >
          Changer encore
        </button>
      </div>
    );
  }
  if (showing !== null) {
    return (
      <div className={styles.ligne}>
        <button
          type="button"
          className={cn(styles.bouton, styles.verre)}
          onClick={() => table.skip()}
        >
          Voir la fin
        </button>
      </div>
    );
  }
  if (phase !== "play" || !open || !round) return null;
  if (choice !== null) {
    return (
      <div className={styles.ligne}>
        <button
          type="button"
          className={cn(styles.bouton, styles.jaune)}
          onClick={() => table.sow()}
        >
          Semer {pebbles(round.board[round.side][choice])}
        </button>
      </div>
    );
  }
  return (
    round.turns < 2 && (
      <p className={styles.phrase}>
        Derrière, tu sèmes vers la droite.
        <br />
        Devant, vers la gauche.
      </p>
    )
  );
}
