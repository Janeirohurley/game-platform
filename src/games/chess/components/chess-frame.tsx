"use client";

import { useContext, type ReactNode } from "react";

import { FreeAreaContext, useMeasuredArea } from "@/components/game-frame/free-area";
import type { FramePlayer, GameFrameProps } from "@/components/game-frame/game-frame";
import { useDesk } from "@/components/game-frame/use-desk";
import {
  foldActions,
  Portrait,
  spoken,
  WoodenFrame,
} from "@/components/game-frame/wooden-frame";
import { cn } from "cn";

import { pieceImage } from "../labels";
import { In3D } from "../view-choice";
import styles from "./chess.module.css";

const TURN_SECONDS = 60;
/** From here on the clock is red. */
const HURRY_SECONDS = 15;

/**
 * The screen around the board, given to `LocalFrame` and `OnlineFrame` in the
 * place of `GameFrame`. From above, the players sit on both sides of the
 * board. In 3D the table fills the window, and they sit in its corners.
 */
export function ChessFrame({
  players,
  freeSeats = 0,
  announcement,
  actions,
  children,
  ...frame
}: GameFrameProps) {
  const in3D = useContext(In3D);
  const desk = useDesk();
  const [area, measure] = useMeasuredArea();
  const me = players.find(({ near }) => near);
  const other = players.find(({ near }) => !near);

  return (
    <WoodenFrame
      {...frame}
      actions={desk ? actions : foldActions(actions, 2)}
      className={cn(styles.jeu, in3D && styles.en3d, frame.bar && styles.enLigne)}
      status={spoken(players.find(({ active }) => active)?.message)}
    >
      {in3D && (
        <FreeAreaContext value={area}>
          <div className={styles.scene}>{children}</div>
        </FreeAreaContext>
      )}
      <div className={styles.table}>
        <Seat player={other} free={freeSeats > 0} className={styles.autre}>
          <div role="status" className={styles.annonces}>
            {announcement}
          </div>
        </Seat>
        {in3D ? (
          <div ref={measure} className={styles.vide} />
        ) : (
          <div className={styles.centre}>{children}</div>
        )}
        <Seat player={me} free={freeSeats > (other ? 0 : 1)} className={styles.toi} />
      </div>
    </WoodenFrame>
  );
}

function Seat({
  player,
  free,
  className,
  children,
}: {
  player: FramePlayer | undefined;
  /** Someone may still sit there. */
  free: boolean;
  className: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn(styles.place, className)}>
      {player ? (
        <PlayerCard player={player} />
      ) : (
        <p className={cn(styles.joueur, styles.libre)}>
          {free ? "1 place libre" : "Place vide"}
        </p>
      )}
      <div className={styles.rang}>{player?.board}</div>
      {children}
    </div>
  );
}

function PlayerCard({ player }: { player: FramePlayer }) {
  const { active, message, secondsLeft, side = "white" } = player;
  const timed = active && secondsLeft != null;

  return (
    <section
      aria-label={player.name}
      aria-current={active || undefined}
      className={cn(
        styles.joueur,
        active && styles.tour,
        active && message?.refused && styles.non,
        timed && secondsLeft <= HURRY_SECONDS && styles.presse,
        player.away && styles.parti,
        !(player.video ?? player.face) && styles.seul,
      )}
    >
      <Portrait
        player={player}
        piece={pieceImage(side === "white" ? "w" : "b", "k")}
        seconds={TURN_SECONDS}
        hurrySeconds={HURRY_SECONDS}
      />
      <span className={styles.nom}>
        <b title={player.name}>{player.name}</b>
        <small>{player.away ? "Sa place est gardée" : player.info}</small>
      </span>
      {/* Read out by the one status line of the frame. */}
      <span aria-hidden className={styles.mot}>
        <strong>
          {message?.name && <span>{message.name}</span>}
          <span>{message?.title}</span>
        </strong>
        <small>{message?.text}</small>
      </span>
      {timed && (
        <span
          role="timer"
          aria-label={`${secondsLeft} secondes`}
          className={styles.chrono}
        >
          {secondsLeft}
        </span>
      )}
    </section>
  );
}
