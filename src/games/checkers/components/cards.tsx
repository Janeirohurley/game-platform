"use client";

import type { ReactNode } from "react";

import { CardButton, FrameCard } from "@/components/game-frame/frame-card";

import { countPieces, opponentOf } from "../engine/board";
import type { Board, Color, PieceKind } from "../engine/types";
import { endText, SIDES, type CheckersEnd } from "../labels";
import styles from "./checkers.module.css";
import { PieceImage } from "./wooden-board";

const RULES: { color: Color; kind: PieceKind; title: string; text: string }[] = [
  {
    color: "white",
    kind: "man",
    title: "Avance",
    text: "Un pion avance d’une case, en diagonale.",
  },
  {
    color: "black",
    kind: "man",
    title: "Prends",
    text: "Saute par-dessus un pion adverse, devant ou derrière.",
  },
  {
    color: "black",
    kind: "man",
    title: "Tu dois prendre",
    text: "C’est obligatoire. Et si tu as le choix, prends le plus de pions possible.",
  },
  {
    color: "white",
    kind: "king",
    title: "Deviens dame",
    text: "Au bout du damier. Une dame avance et recule d’une case.",
  },
];

/** What the engine does, no more: it changes with the engine. */
export function RulesCard({ onClose }: { onClose: () => void }) {
  return (
    <FrameCard
      key="rules"
      className={styles.fenetre}
      title="Les règles"
      onClose={onClose}
      actions={
        <CardButton main onClick={onClose}>
          J’ai compris
        </CardButton>
      }
    >
      <ul className={styles.regles}>
        {RULES.map(({ color, kind, title, text }) => (
          <li key={title}>
            <PieceImage color={color} kind={kind} />
            <span>
              <b>{title}</b>
              {text}
            </span>
          </li>
        ))}
      </ul>
    </FrameCard>
  );
}

const clock = (ms: number) => {
  const seconds = Math.max(0, Math.round(ms / 1_000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/** What the end card says, for `LocalFrame` and `OnlineFrame`. */
export function endCard(
  end: CheckersEnd,
  {
    board,
    durationMs,
    names,
    viewer = null,
  }: {
    board: Board;
    durationMs: number;
    names?: Record<Color, string>;
    /** The side of the reader; null for a spectator, or on one device. */
    viewer?: Color | null;
  },
): { title: string; text: ReactNode; image?: ReactNode } {
  const { title, text } = endText(end, names, viewer);
  const lost = (side: Color) => 12 - countPieces(board, side);
  const figures: [string, string | number][] = viewer
    ? [
        ["Pris", lost(opponentOf(viewer))],
        ["Perdus", lost(viewer)],
      ]
    : [
        [`${SIDES.black.name} pris`, lost("black")],
        [`${SIDES.white.name} pris`, lost("white")],
      ];
  figures.push(["Durée", clock(durationMs)]);

  return {
    title,
    image: end.winner && (
      <PieceImage color={end.winner} kind="king" className={styles.finImage} />
    ),
    text: (
      <>
        <p>{text}</p>
        <dl className={styles.bilan}>
          {figures.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </>
    ),
  };
}
