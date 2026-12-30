"use client";

import type { ReactNode } from "react";
import { ChevronLeft, createLucideIcon, Crown, MicOff, Settings2 } from "lucide-react";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import { cn } from "cn";

import { CardButton, FrameCard } from "./frame-card";
import {
  ActionButton,
  giveKeysBack,
  keepDoubleClicks,
  PanelButton,
  type FrameAction,
  type FramePlayer,
  type GameFrameProps,
} from "./game-frame";
import { EffectsCanvas } from "./mood";
import styles from "./wooden-frame.module.css";

/** The button that opens `RulesCard`. */
export const RulesIcon = createLucideIcon("question", [
  ["path", { d: "M7.5 8C7.5 2 17 2 17 8C17 12 12 12 12 16", key: "hook" }],
  ["circle", { cx: "12", cy: "20.5", r: "1", fill: "currentColor", key: "dot" }],
]);

/** What a screen reader hears of the turn. */
export const spoken = (message: FramePlayer["message"]) =>
  message &&
  `${message.name ?? ""} ${message.title}${/[!?]$/.test(message.title) ? "" : "."} ${message.text}`;

/** On a phone the bar is short: what comes after `kept` goes in one menu. */
export function foldActions(actions: FrameAction[], kept: number): FrameAction[] {
  if (actions.length <= kept + 1) return actions;
  return [
    ...actions.slice(0, kept),
    {
      label: "Options",
      icon: Settings2,
      panel: (
        <div className="grid gap-2">
          {actions.slice(kept).map((action) => (
            <div key={action.label} className="contents">
              {action.panel ?? (
                <PanelButton wide onClick={() => action.onClick?.()}>
                  {action.label}
                </PanelButton>
              )}
            </div>
          ))}
        </div>
      ),
    },
  ];
}

/**
 * What draughts and Ludo have around their wooden board: the bar at the top,
 * the side panels, the bottom, the voice. The table itself is `children`.
 */
export function WoodenFrame({
  title,
  badge,
  actions,
  pot,
  status,
  bottom,
  bar,
  left,
  right,
  onQuit,
  className,
  children,
}: Pick<
  GameFrameProps,
  "title" | "actions" | "pot" | "bottom" | "bar" | "left" | "right" | "onQuit" | "children"
> & {
  /** A few words next to the title: the round. */
  badge?: string;
  status?: string;
  className?: string;
}) {
  return (
    <main
      lang="fr"
      className={cn(ARCADE_FONTS, styles.jeu, className)}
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
        {badge && <p className={styles.manche}>{badge}</p>}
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
        <div className={styles.zone}>{children}</div>
        {right}
      </div>

      <p role="status" className="sr-only">
        {status}
      </p>
      {bottom && <footer className={styles.bas}>{bottom}</footer>}
      {bar && <div className={styles.voix}>{bar}</div>}
      <EffectsCanvas />
    </main>
  );
}

/**
 * The round face of a player: their camera or picture with their piece on it,
 * or the piece alone. The time left is a ring around it.
 */
export function Portrait({
  player,
  piece,
  seconds,
  hurrySeconds,
  ring,
}: {
  player: FramePlayer;
  /** The picture of their piece. */
  piece: string;
  /** The whole time of a turn: a full ring. */
  seconds: number;
  hurrySeconds: number;
  /** Keep the ring around a piece alone. */
  ring?: boolean;
}) {
  const { active, secondsLeft } = player;
  const face = player.video ?? player.face;
  const timed = active && secondsLeft != null;

  return (
    <span
      className={cn(
        styles.visage,
        !face && styles.seul,
        active && styles.tour,
        player.message?.refused && styles.non,
        timed && secondsLeft <= hurrySeconds && styles.presse,
        player.speaking && styles.parle,
      )}
    >
      {(face || ring) && (
        <svg aria-hidden viewBox="0 0 100 100" className={styles.anneau}>
          <circle cx="50" cy="50" r="46" />
          <circle
            cx="50"
            cy="50"
            r="46"
            pathLength={seconds}
            strokeDasharray={`${timed ? secondsLeft : 0} ${seconds}`}
            className={styles.reste}
          />
        </svg>
      )}
      {face && <span className={styles.rond}>{face}</span>}
      {/* eslint-disable-next-line @next/next/no-img-element -- already at its size */}
      <img src={piece} alt="" draggable={false} className={styles.camp} />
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
  );
}

/** What the game does, no more: the lines change with its rules. */
export function RulesCard({
  title = "Les règles",
  rules,
  note,
  className,
  onClose,
}: {
  title?: string;
  rules: { image: ReactNode; title: string; text: string }[];
  note?: string;
  className?: string;
  onClose: () => void;
}) {
  return (
    <FrameCard
      key="rules"
      className={cn(styles.fenetre, className)}
      title={title}
      onClose={onClose}
      actions={
        <CardButton main onClick={onClose}>
          J’ai compris
        </CardButton>
      }
    >
      <ul className={styles.regles}>
        {rules.map(({ image, title, text }) => (
          <li key={title}>
            {image}
            <span>
              <b>{title}</b>
              {text}
            </span>
          </li>
        ))}
      </ul>
      {note && <p className="mt-3 text-[13.5px]">{note}</p>}
    </FrameCard>
  );
}

/** The bar of the voice, for a frame that puts it somewhere else. */
export const VOICE = styles.voix;
/** The size of these windows, and of the piece above the end card. */
export const CARD_SIZE = styles.fenetre;
export const END_IMAGE = styles.finImage;
