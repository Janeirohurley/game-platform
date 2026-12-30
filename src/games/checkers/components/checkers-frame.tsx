"use client";

import { ChevronLeft, createLucideIcon, Crown, MicOff } from "lucide-react";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import {
  ActionButton,
  giveKeysBack,
  keepDoubleClicks,
  type FramePlayer,
  type GameFrameProps,
} from "@/components/game-frame/game-frame";
import { cn } from "cn";

import styles from "./checkers.module.css";
import { PieceImage } from "./wooden-board";

/** The button that opens `RulesCard`. */
export const RulesIcon = createLucideIcon("question", [
  ["path", { d: "M7.5 8C7.5 2 17 2 17 8C17 12 12 12 12 16", key: "hook" }],
  ["circle", { cx: "12", cy: "20.5", r: "1", fill: "currentColor", key: "dot" }],
]);

const TURN_SECONDS = 60;
/** From here on the clock is red. */
const HURRY_SECONDS = 15;

/**
 * The screen around the draughts board, given to `LocalFrame` and
 * `OnlineFrame` in the place of `GameFrame`. The players sit on both sides of
 * the board, and the message of the turn is in the card of who plays.
 */
export function CheckersFrame({
  title,
  players,
  freeSeats = 0,
  actions,
  pot,
  announcement,
  bottom,
  bar,
  left,
  right,
  onQuit,
  children,
}: GameFrameProps) {
  const me = players.find(({ near }) => near);
  const other = players.find(({ near }) => !near);
  const message = players.find(({ active }) => active)?.message;

  return (
    <main
      lang="fr"
      className={cn(ARCADE_FONTS, styles.jeu)}
      ref={keepDoubleClicks}
    >
      <header className={styles.haut}>
        <button
          type="button"
          aria-label="Quitter"
          onClick={(event) => {
            giveKeysBack(event);
            onQuit();
          }}
          className={styles.quitter}
        >
          <ChevronLeft aria-hidden strokeWidth={2.4} className="size-6" />
          <span>Quitter</span>
        </button>
        <h1 className={pot ? "sr-only" : styles.titre}>{title}</h1>
        {pot && <div className={styles.pot}>{pot}</div>}
        {actions.map((action) => (
          <span
            key={action.label}
            className={action.alert ? styles.alerte : "contents"}
          >
            <ActionButton action={{ ...action, alert: false }} />
          </span>
        ))}
      </header>

      <div className={styles.milieu}>
        {left}
        <div className={styles.zone}>
          <div className={styles.table}>
            <Seat player={other} free={freeSeats > 0}>
              <div role="status" className={styles.annonces}>
                {announcement}
              </div>
            </Seat>
            <div className={styles.centre}>{children}</div>
            <Seat player={me} free={freeSeats > (other ? 0 : 1)} />
          </div>
        </div>
        {right}
      </div>

      <p role="status" className="sr-only">
        {message && `${message.name ?? ""} ${message.title}${/[!?]$/.test(message.title) ? "" : "."} ${message.text}`}
      </p>
      {bottom && <footer className={styles.bas}>{bottom}</footer>}
      {bar && <div className={styles.voix}>{bar}</div>}
    </main>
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
  const portrait = player.video ?? player.face;
  const timed = active && secondsLeft != null;

  return (
    <section
      aria-label={player.name}
      aria-current={active || undefined}
      className={cn(
        styles.joueur,
        !portrait && styles.seul,
        active && styles.tour,
        active && message?.refused && styles.non,
        timed && secondsLeft <= HURRY_SECONDS && styles.presse,
        player.away && styles.parti,
        player.speaking && styles.parle,
      )}
    >
      <span className={styles.visage}>
        {portrait && (
          <>
            <svg aria-hidden viewBox="0 0 100 100" className={styles.anneau}>
              <circle cx="50" cy="50" r="46" />
              <circle
                cx="50"
                cy="50"
                r="46"
                pathLength={TURN_SECONDS}
                strokeDasharray={`${timed ? secondsLeft : 0} ${TURN_SECONDS}`}
                className={styles.reste}
              />
            </svg>
            <span className={styles.rond}>{portrait}</span>
          </>
        )}
        <PieceImage color={side} className={styles.camp} />
        {player.host && (
          <span className={styles.hote}>
            <Crown aria-hidden strokeWidth={2.6} className="size-3" />
            <span className="sr-only">Hôte</span>
          </span>
        )}
        {player.micMuted && (
          <span className={styles.muet}>
            <MicOff aria-hidden strokeWidth={2.6} className="size-3" />
            <span className="sr-only">Micro coupé</span>
          </span>
        )}
      </span>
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
