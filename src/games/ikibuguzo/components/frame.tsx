"use client";

import { createContext, useContext, type ReactNode } from "react";

import type { FramePlayer, GameFrameProps } from "@/components/game-frame/game-frame";
import { Portrait, spoken, WoodenFrame } from "@/components/game-frame/wooden-frame";
import { cn } from "cn";

import styles from "./ikibuguzo.module.css";

/** From here on the clock is red, then it beats. */
const HURRY_SECONDS = 15;
const LAST_SECONDS = 10;

/** What only the frame of this game shows. */
export const FrameInfo = createContext<{
  /** « Manche 1/2 » */
  badge?: string;
  /** The bottom holds the gestures of the turn, right under the board. */
  playing: boolean;
}>({ playing: false });

/**
 * The screen around the board, given to `LocalFrame` and `OnlineFrame` in the
 * place of `GameFrame`: the players sit on both sides of the board.
 */
export function IkibuguzoFrame({
  players,
  freeSeats = 0,
  announcement,
  bottom,
  children,
  ...frame
}: GameFrameProps) {
  const { badge, playing } = useContext(FrameInfo);
  const me = players.find(({ near }) => near);
  const other = players.find(({ near }) => !near);

  return (
    <WoodenFrame
      {...frame}
      badge={badge}
      bottom={playing ? undefined : bottom}
      className={cn(styles.jeu, frame.bar && styles.enLigne)}
      status={spoken(players.find(({ active }) => active)?.message)}
    >
      <div className={cn(styles.table, playing && styles.joue)}>
        <Seat player={other} free={freeSeats > 0} className={styles.autre}>
          <div role="status" className={styles.annonces}>
            {announcement}
          </div>
        </Seat>
        <div className={styles.centre}>{children}</div>
        <Seat player={me} free={freeSeats > (other ? 0 : 1)} className={styles.toi} />
        {playing && <div className={styles.gestes}>{bottom}</div>}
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
    <div className={className}>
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
  const { active, message, secondsLeft, secondsTotal = 60, near } = player;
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
        player.away && styles.absent,
      )}
    >
      <Portrait
        player={player}
        piece={`/ikibuguzo/caillou-${near ? 1 : 5}.webp`}
        seconds={secondsTotal}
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
          // Again at each second: the beat starts over.
          key={secondsLeft <= LAST_SECONDS ? secondsLeft : "calm"}
          role="timer"
          aria-label={`${secondsLeft} secondes`}
          className={cn(styles.chrono, secondsLeft <= LAST_SECONDS && styles.bat)}
        >
          {secondsLeft}
        </span>
      )}
    </section>
  );
}
