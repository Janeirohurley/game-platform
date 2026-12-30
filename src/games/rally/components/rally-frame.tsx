"use client";

import { createContext, useContext } from "react";

import { FreeAreaContext, useMeasuredArea } from "@/components/game-frame/free-area";
import type { FramePlayer, GameFrameProps } from "@/components/game-frame/game-frame";
import { Portrait, VOICE, WoodenFrame } from "@/components/game-frame/wooden-frame";
import { cn } from "cn";

import { paddleImage } from "../labels";
import styles from "./rally.module.css";

/** What the game adds to its frame: the points of the near and far sides… */
export const RallyBoard = createContext<{
  scores: readonly [number, number];
  /** …the rally, or the longest one… */
  line: string | null;
  /** …and the round button on the left. */
  leftHanded: boolean;
}>({ scores: [0, 0], line: null, leftHanded: false });

/**
 * The screen around the ping-pong hall, given to `LocalFrame` and
 * `OnlineFrame` in the place of `GameFrame`. The hall fills the window; the
 * score, the voice and the commands leave the table free.
 */
export function RallyFrame({
  players,
  freeSeats = 0,
  announcement,
  pot,
  bar,
  children,
  ...frame
}: GameFrameProps) {
  const { scores, line, leftHanded } = useContext(RallyBoard);
  const [area, measure] = useMeasuredArea();
  const me = players.find(({ near }) => near);
  const other = players.find(({ near }) => !near);

  return (
    <WoodenFrame {...frame} className={cn(styles.jeu, leftHanded && styles.gaucher)}>
      <FreeAreaContext value={area}>{children}</FreeAreaContext>
      <div role="group" aria-label="Score" className={styles.score}>
        <Side player={me} which="near" points={scores[0]} free={freeSeats > (other ? 0 : 1)} />
        <Side player={other} which="far" points={scores[1]} free={freeSeats > 0} />
      </div>
      <div className={styles.ligne}>
        {pot && <div className={styles.pot}>{pot}</div>}
        {line && <p className={styles.echange}>{line}</p>}
      </div>
      {bar && <div className={cn(VOICE, styles.voix)}>{bar}</div>}
      <div ref={measure} className={styles.libre}>
        <div role="status" className={styles.nouvelles}>
          {announcement}
        </div>
      </div>
    </WoodenFrame>
  );
}

function Side({
  player,
  which,
  points,
  free,
}: {
  player: FramePlayer | undefined;
  which: "near" | "far";
  points: number;
  /** Someone may still sit there. */
  free: boolean;
}) {
  return (
    <div
      aria-current={player?.active || undefined}
      className={cn(styles.cote, player?.active && styles.sert, player?.away && styles.parti)}
    >
      {player && (
        <Portrait player={player} piece={paddleImage(which)} seconds={1} hurrySeconds={0} />
      )}
      <span className={styles.nom}>
        <b title={player?.name}>{player ? player.name : free ? "Place libre" : "Place vide"}</b>
        {player && <small>{player.away ? "Sa place est gardée" : player.info}</small>}
      </span>
      <span className={styles.points}>{points}</span>
    </div>
  );
}
