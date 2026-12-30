"use client";

import type { FramePlayer, GameFrameProps } from "@/components/game-frame/game-frame";
import { Portrait, spoken, WoodenFrame } from "@/components/game-frame/wooden-frame";
import { cn } from "cn";

import styles from "./checkers.module.css";
import { pieceImage } from "./wooden-board";

const TURN_SECONDS = 60;
/** From here on the clock is red. */
const HURRY_SECONDS = 15;

/**
 * The screen around the draughts board, given to `LocalFrame` and
 * `OnlineFrame` in the place of `GameFrame`. The players sit on both sides of
 * the board, and the message of the turn is in the card of who plays.
 */
export function CheckersFrame({
  players,
  freeSeats = 0,
  announcement,
  children,
  ...frame
}: GameFrameProps) {
  const me = players.find(({ near }) => near);
  const other = players.find(({ near }) => !near);

  return (
    <WoodenFrame
      {...frame}
      status={spoken(players.find(({ active }) => active)?.message)}
    >
      <div className={styles.table}>
        <Seat player={other} free={freeSeats > 0}>
          <div role="status" className={styles.annonces}>
            {announcement}
          </div>
        </Seat>
        <div className={styles.centre}>{children}</div>
        <Seat player={me} free={freeSeats > (other ? 0 : 1)} />
      </div>
    </WoodenFrame>
  );
}

function Seat({
  player,
  free,
  children,
}: {
  player: FramePlayer | undefined;
  /** Someone may still sit there. */
  free: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className={styles.place}>
      {player ? (
        <PlayerCard player={player} />
      ) : (
        <p className={cn(styles.joueur, styles.libre)}>
          {free ? "1 place libre" : "Place vide"}
        </p>
      )}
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
      )}
    >
      <Portrait
        player={player}
        piece={pieceImage(side)}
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
