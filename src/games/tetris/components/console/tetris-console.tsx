import { useRef, type ReactNode } from "react";

import { cn } from "cn";

import type { TetrisState } from "../../engine";
import { useClearedLines } from "../../use-cleared-lines";
import { ConsoleDecor } from "./console-decor";
import { ConsoleKeyboard } from "./console-keyboard";
import type { ConsoleKey, ConsolePhase, ConsolePressed } from "./console-keys";
import { fitConsole } from "./console-size";
import { LcdClock } from "./lcd-clock";
import { MusicIcon, PauseIcon } from "./lcd-icons";
import { LcdMatrix, LcdNext } from "./lcd-matrix";
import { LcdNumber } from "./lcd-number";
import styles from "./tetris-console.module.css";
import { useConsoleEffects } from "./use-console-effects";

interface TetrisConsoleProps {
  game: TetrisState;
  /** Change quand `game` n'est plus la suite de la même partie. */
  who?: string;
  pressed: ConsolePressed;
  /** Vrai un court instant après une chute : la console « recule » d'un cran. */
  dropped: boolean;
  onKey: (key: ConsoleKey, phase: ConsolePhase) => void;
  /** Les boutons ne servent à rien pour l'instant (spectateur, éliminé). */
  disabled?: boolean;
  /** « Tourner » sous le pouce gauche. */
  leftHanded: boolean;
  /** Ce qui n'existe pas en ligne : record, son, pause, heure. */
  solo?: { best: number; soundOn: boolean; paused: boolean };
}

/**
 * Console portable complète (cadre, écran LCD, panneau d'état, boutons).
 * Composant purement visuel : il ne connaît ni le moteur ni le clavier, il
 * affiche l'état reçu et remonte les appuis via `onKey`.
 */
export function TetrisConsole({
  game,
  who,
  pressed,
  dropped,
  onKey,
  disabled = false,
  leftHanded,
  solo,
}: TetrisConsoleProps) {
  const { flash, gain } = useClearedLines(game, who);

  const screen = useRef<HTMLDivElement>(null);
  const { high, still } = useConsoleEffects(screen, { game, who, flash, audible: solo !== undefined });

  return (
    <div
      ref={fitConsole}
      className={cn(styles.app, dropped && styles.drop, leftHanded && styles.gaucher)}
    >
      <div ref={screen} data-ecran className={styles.rect}>
        <ConsoleDecor />

        <div className={cn(styles.screen, high && styles.danger, still && styles.calme)}>
          <div className={styles.panel}>
            <LcdMatrix game={game} flash={flash} />

            <div className={styles.state}>
              <Counter label={gain === null ? "Score" : <b data-gain>+{gain}</b>}>
                <LcdNumber value={game.score} label="Score" />
              </Counter>
              <Counter label="Lignes">
                <LcdNumber value={game.lines} label="Lignes" />
              </Counter>
              <Counter label="Niveau" mark>
                <LcdNumber value={game.level} length={1} label="Niveau" />
              </Counter>
              <div>
                <p className={styles.stateLabel}>Prochain</p>
                <LcdNext type={game.queue[0]} />
              </div>
              {solo && (
                <>
                  <Counter label="Record" className={styles.recordLcd}>
                    <LcdNumber value={Math.max(solo.best, game.score)} label="Record" />
                  </Counter>
                  <div className={styles.basLcd}>
                    <MusicIcon on={solo.soundOn} />
                    <PauseIcon paused={solo.paused} />
                    <LcdClock />
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <ConsoleKeyboard
        pressed={pressed}
        onKey={onKey}
        disabled={disabled}
        extras={solo !== undefined}
      />
    </div>
  );
}

function Counter({
  label,
  mark,
  className,
  children,
}: {
  label: ReactNode;
  /** Il grossit quand on change de niveau. */
  mark?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={className}>
      <p className={styles.stateLabel}>{label}</p>
      <div data-niveau={mark || undefined} className={styles.stateValue}>{children}</div>
    </div>
  );
}
