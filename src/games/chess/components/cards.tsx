"use client";

import type { ReactNode } from "react";
import { createLucideIcon } from "lucide-react";

import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { CARD_SIZE, END_IMAGE, RulesCard } from "@/components/game-frame/wooden-frame";

import {
  otherSide,
  pieceImage,
  PROMOTION_CHOICES,
  SIDES,
  smallImage,
  takenBy,
} from "../labels";
import type { ChessColor, ChessPromotionPiece, ChessSnapshot } from "../types";
import styles from "./chess.module.css";

/** Two arrows that turn around the board. */
export const FlipIcon = createLucideIcon("flip-board", [
  ["path", { d: "M3 11A9 7 0 0 1 19 7M20 3V7.5H15.5", key: "top" }],
  ["path", { d: "M21 13A9 7 0 0 1 5 17M4 21V16.500H8.500", key: "bottom" }],
]);

const PieceImage = ({
  color = "w",
  type,
  className,
}: {
  color?: ChessColor;
  type: string;
  className?: string;
}) => (
  // eslint-disable-next-line @next/next/no-img-element -- already at its size
  <img src={pieceImage(color, type)} alt="" draggable={false} className={className} />
);

const RULES = [
  ["k", "Le but", "Attaque le roi de l’autre jusqu’à ce qu’il ne puisse plus s’échapper : échec et mat."],
  ["q", "Dame", "Dans tous les sens, aussi loin qu’elle veut."],
  ["r", "Tour", "Tout droit, aussi loin qu’elle veut."],
  ["b", "Fou", "En diagonale, aussi loin qu’il veut."],
  ["n", "Cavalier", "Deux cases tout droit, puis une de côté. Il saute par-dessus."],
  ["p", "Pion", "Une case en avant, deux au départ. Il prend en diagonale."],
].map(([type, title, text]) => ({
  image: <PieceImage type={type} className={styles.regle} />,
  title,
  text,
}));

export function HowToPlay({ in3D, onClose }: { in3D: boolean; onClose: () => void }) {
  return (
    <RulesCard
      title="Comment jouer"
      rules={RULES}
      note={`Touche une pièce : ses coups s’allument en vert, ses prises en rouge.${in3D ? " Glisse pour tourner la table." : ""}`}
      onClose={onClose}
    />
  );
}

/** Promotion cannot be guessed: the player must choose the new piece. */
export function PromotionCard({
  color,
  onPick,
  onCancel,
}: {
  color: ChessColor;
  onPick: (piece: ChessPromotionPiece) => void;
  onCancel: () => void;
}) {
  return (
    <FrameCard
      key="promotion"
      className={styles.promotion}
      title="Ton pion devient…"
      onClose={onCancel}
      actions={
        <CardButton tone="mauve" onClick={onCancel}>
          Annuler le coup
        </CardButton>
      }
    >
      <div className={styles.promotions}>
        {PROMOTION_CHOICES.map(({ piece, label }) => (
          <button key={piece} type="button" onClick={() => onPick(piece)}>
            <PieceImage color={color} type={piece} />
            {label}
          </button>
        ))}
      </div>
    </FrameCard>
  );
}

/** Online there is no pause: the view is chosen here. */
export function ViewCard({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  return (
    <FrameCard
      key="view"
      className={CARD_SIZE}
      title="Réglages"
      onClose={onClose}
      actions={
        <CardButton main onClick={onClose}>
          Revenir au jeu
        </CardButton>
      }
    >
      {children}
    </FrameCard>
  );
}

export const winnerImage = (winner: ChessColor | null) =>
  winner && <PieceImage color={winner} type="k" className={END_IMAGE} />;

/** The pieces a side has taken, next to its card. */
export function Taken({ side, snapshot }: { side: ChessColor; snapshot: ChessSnapshot }) {
  const { types, names, ahead } = takenBy(side, snapshot);
  return (
    <div
      role="img"
      aria-label={
        types.length > 0
          ? `${SIDES[side].name} : a pris ${names}`
          : "Aucune pièce prise"
      }
      className={styles.pris}
    >
      {types.map((type, index) => (
        // eslint-disable-next-line @next/next/no-img-element -- already at its size
        <img
          key={index}
          src={smallImage(otherSide(side), type)}
          alt=""
          data-suite={(index > 0 && types[index - 1] !== type) || undefined}
        />
      ))}
      {ahead > 0 && types.length > 0 && <b>+{ahead}</b>}
    </div>
  );
}
