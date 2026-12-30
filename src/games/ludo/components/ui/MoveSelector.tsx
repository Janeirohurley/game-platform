"use client";

import type { GameState } from "../../types/game";
import { destinationOf } from "../../utils/rules";
import { getTrack } from "../../utils/positionUtils";
import { themeFor } from "../../data/boardTheme";
import { BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { giveKeysBack } from "@/components/game-frame/game-frame";
import { Pawn } from "@/components/pawn";
import { playSound } from "@/lib/sounds";
import { cn } from "cn";

// Sélection précise du pion à jouer.
//
// Viser un pion dans la scène 3D est imprécis — surtout au doigt, et plus
// encore quand deux pions partagent une case et se recouvrent. Ce panneau
// liste les pions RÉELLEMENT jouables (ceux que le moteur a marqués
// `canMove`) sous forme de gros boutons : la cible est large, sans ambiguïté
// et indépendante de l'angle de caméra.
//
// Le libellé dit ce que le pion VA faire. Deux pions empilés ont forcément
// la même destination, donc le même libellé : quand les libellés se
// ressemblent, le choix n'a pas d'importance — et sinon ils sont distincts.
function MoveSelector({
  gameState,
  onSelectPiece,
}: {
  gameState: GameState;
  onSelectPiece: (pieceIndex: number) => void;
}) {
  const player = gameState.players[gameState.currentPlayerIndex];
  const dice = gameState.diceValue;
  if (!player || dice === null) return null;

  const movable = player.pieces
    .map((piece, index) => ({ piece, index }))
    .filter(({ piece }) => piece.canMove);

  if (movable.length === 0) return null;

  const track = getTrack(gameState.playerCount);
  const palette = themeFor(track.shape).players;

  const labelFor = (index: number, position: number) => {
    if (position === -1) return "Sortir";
    const destination = destinationOf(
      { index, position },
      dice,
      track.finishedPosition,
    );
    if (destination === null) return "Avancer";
    if (destination === track.finishedPosition) return "Au centre";
    if (destination >= track.homeColumnStart) {
      return `Couloir ${destination - track.homeColumnStart + 1}`;
    }
    return `Case ${destination}`;
  };

  return (
    <div
      role="group"
      aria-label={movable.length > 1 ? "Choisis un pion" : "Joue ce pion"}
      className="pointer-events-auto flex w-full max-w-[560px] justify-center gap-2"
    >
      {movable.map(({ piece, index }) => (
        <button
          key={piece.id}
          type="button"
          onClick={(event) => {
            giveKeysBack(event);
            playSound("buttonClick");
            onSelectPiece(index);
          }}
          className={cn(
            BUTTON_YELLOW,
            FOCUS,
            "mb-1.5 flex h-[54px] min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 rounded-2xl px-1.5 text-left sm:gap-2 text-[#14102b] sm:max-w-[190px]",
          )}
        >
          <Pawn color={palette[player.color]} className="h-7 shrink-0 sm:h-9" />
          <span className="min-w-0 leading-tight">
            <span className="block text-[15px] font-bold whitespace-nowrap">Pion {index + 1}</span>
            <span className="block truncate text-[13px]">
              {labelFor(index, piece.position)}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

export default MoveSelector;
