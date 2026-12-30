"use client";

import { createContext, useContext, useEffect, useRef } from "react";

import { FreeAreaContext, useMeasuredArea } from "@/components/game-frame/free-area";
import type { FramePlayer, GameFrameProps } from "@/components/game-frame/game-frame";
import { Portrait, VOICE, WoodenFrame } from "@/components/game-frame/wooden-frame";
import { pop } from "@/lib/game-effects";
import { playNow, SOUNDS } from "@/lib/game-sounds";
import { cn } from "cn";

import { paddleImage } from "../labels";
import styles from "./rally.module.css";

/** What the game adds to its frame: the points of the near and far sides… */
export const RallyBoard = createContext<{
  scores: readonly [number, number];
  /** …the hits of the rally under way… */
  rally: number;
  /** …the longest one, once the match has begun… */
  best: number | null;
  /** …and the round button on the left. */
  leftHanded: boolean;
}>({ scores: [0, 0], rally: 0, best: null, leftHanded: false });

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
  const { scores, rally, best, leftHanded } = useContext(RallyBoard);
  const line = useRef<HTMLParagraphElement>(null);
  const [area, measure] = useMeasuredArea();
  const me = players.find(({ near }) => near);
  const other = players.find(({ near }) => !near);

  // Ten, twenty, thirty hits: the line grows.
  useEffect(() => {
    if (rally === 0 || rally % 10 !== 0) return;
    pop(line.current, 1.25, 320);
    playNow(SOUNDS.streak(Math.min(6, rally / 10)), 60);
  }, [rally]);

  const record = useRef(best ?? 0);
  useEffect(() => {
    if (rally > 0 || best === null) return;
    if (best > record.current) pop(line.current, 1.2, 360, 260);
    record.current = best;
  }, [rally, best]);

  return (
    <WoodenFrame {...frame} className={cn(styles.jeu, leftHanded && styles.gaucher)}>
      <FreeAreaContext value={area}>{children}</FreeAreaContext>
      <div role="group" aria-label="Score" className={styles.score}>
        <Side player={me} which="near" points={scores[0]} free={freeSeats > (other ? 0 : 1)} />
        <Side player={other} which="far" points={scores[1]} free={freeSeats > 0} />
      </div>
      <div className={styles.ligne}>
        {pot && <div className={styles.pot}>{pot}</div>}
        {best !== null && (
          <p ref={line} className={styles.echange}>
            {rally > 0 ? `Échange ${rally}` : `Record ${best}`}
          </p>
        )}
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
      <span data-points={which} className={styles.points}>{points}</span>
    </div>
  );
}
