"use client";

import type { ReactNode } from "react";

import type { EndMood } from "@/components/game-frame/mood";
import { END_IMAGE } from "@/components/game-frame/wooden-frame";

import { countPieces, opponentOf } from "../engine/board";
import type { Board, Color } from "../engine/types";
import { endText, SIDES, type CheckersEnd } from "../labels";
import styles from "./checkers.module.css";
import { PieceImage, pieceImage } from "./wooden-board";

/** What the engine does, no more: it changes with the engine. */
export const RULES = [
  {
    image: <PieceImage color="white" />,
    title: "Avance",
    text: "Un pion avance d’une case, en diagonale.",
  },
  {
    image: <PieceImage color="black" />,
    title: "Prends",
    text: "Saute par-dessus un pion adverse, devant ou derrière.",
  },
  {
    image: <PieceImage color="black" />,
    title: "Tu dois prendre",
    text: "C’est obligatoire. Et si tu as le choix, prends le plus de pions possible.",
  },
  {
    image: <PieceImage color="white" kind="king" />,
    title: "Deviens dame",
    text: "Au bout du damier. Une dame avance et recule d’une case.",
  },
];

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
): { title: string; text: ReactNode; image?: ReactNode; mood: EndMood } {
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
    mood: {
      result: !end.winner ? "draw" : !viewer || viewer === end.winner ? "won" : "lost",
      images: end.winner ? [pieceImage(end.winner)] : [],
    },
    image: end.winner && (
      <PieceImage color={end.winner} kind="king" className={END_IMAGE} />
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
