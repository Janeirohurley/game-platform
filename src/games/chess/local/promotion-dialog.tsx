"use client";

import {
  CardButton,
  FrameCard,
} from "@/components/game-frame/frame-card";

import type { ChessColor, ChessPromotionPiece } from "../types";
import { pieceGlyph, PROMOTION_CHOICES } from "./piece-glyphs";

/** Promotion cannot be guessed: the player must choose the new piece. */
export function PromotionDialog({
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
      title="Ton pion devient…"
      onClose={onCancel}
      actions={
        <>
          <div className="grid grid-cols-2 gap-3">
            {PROMOTION_CHOICES.map(({ piece, label }) => (
              <CardButton key={piece} onClick={() => onPick(piece)}>
                <span aria-hidden className="mr-2 align-middle text-3xl">
                  {pieceGlyph(color, piece)}
                </span>
                {label}
              </CardButton>
            ))}
          </div>
          <CardButton onClick={onCancel}>Annuler le coup</CardButton>
        </>
      }
    />
  );
}
