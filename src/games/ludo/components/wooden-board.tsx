"use client";

import { useRef, type CSSProperties } from "react";

import { giveKeysBack } from "@/components/game-frame/game-frame";
import { ofName } from "@/lib/games/paid";
import { cn } from "cn";

import type { LudoColor, LudoVariant } from "../data/track";
import { boardImage, pawnImage } from "../labels";
import { describe, type Choice } from "../moves";
import {
  angleOf,
  cornersOf,
  JAILED,
  shiftOf,
  spotOf,
  turned,
  turnsFor,
  type Spot,
} from "../pieces";
import type { Player } from "../types/game";
import { useLudoEffects } from "../use-ludo-effects";
import type { LudoShow } from "../use-ludo-show";
import { getTrack } from "../utils/positionUtils";
import styles from "./ludo.module.css";

/** The picture of a pawn. Its colour is always written next to it. */
export function PawnImage({
  color,
  className,
}: {
  color: LudoColor;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- already at its size
    <img src={pawnImage(color)} alt="" draggable={false} className={className} />
  );
}

/** In cells: from the centre to the wood, and the medal in the middle. */
const INSIDE: Record<number, { edge: number; medal: number }> = {
  4: { edge: 7.5, medal: 0.47 },
  6: { edge: 9.36, medal: 1.34 },
  8: { edge: 10.7, medal: 1.66 },
};

/** The inside of the wood, as a `clip-path` of the picture. */
function insideOf(arms: number): string {
  const radius = INSIDE[arms].edge / Math.cos(Math.PI / arms);
  const corners = Array.from({ length: arms }, (_, corner) => {
    const angle = ((2 * corner + 1) * Math.PI) / arms - Math.PI / 2;
    const x = (radius * Math.cos(angle)).toFixed(3);
    const z = (radius * Math.sin(angle)).toFixed(3);
    return `calc(var(--ox) + ${x} * var(--u)) calc(var(--oy) + ${z} * .8988 * var(--u))`;
  });
  return `polygon(${corners.join(",")})`;
}

/**
 * The wooden board and its pawns: pictures and CSS, all measured in `--u`,
 * the width of a cell. The pawns are the buttons. It turns inside its wood so that
 * the base of the reader is at the bottom.
 */
export function WoodenBoard({
  players,
  playerCount,
  variant,
  ownSeat,
  show,
  current,
  choices,
  isMe,
  onChoose,
}: {
  players: readonly Player[];
  playerCount: number;
  variant?: LudoVariant;
  /** The seat of the reader, when there is one. */
  ownSeat: number | undefined;
  /** Where the pawns are seen, and the one on its way. */
  show: LudoShow;
  current: Player | undefined;
  choices: readonly Choice[];
  isMe: (player: Player) => boolean;
  onChoose: (pieceIndex: number) => void;
}) {
  const track = getTrack(playerCount, variant);
  const turns = turnsFor(ownSeat, playerCount);
  const angle = angleOf(turns, playerCount);
  const arms = cornersOf(playerCount).length;
  const { seen } = show;
  const walking = show.walk?.piece;
  const root = useRef<HTMLDivElement>(null);
  useLudoEffects(root, { show, players, playerCount, variant, angle });
  const cellOf = ({ x, z }: Spot) => `${x.toFixed(2)},${z.toFixed(2)}`;

  const pawns = players.flatMap((player) =>
    player.pieces.flatMap(({ id, position }, index) => {
      const at = seen[id] ?? position;
      // It waits under the card of who took it: see `Cell`.
      if (at === JAILED) return [];
      return {
        id,
        player,
        index,
        at,
        spot: spotOf(at, player.color, index, playerCount),
        shared: at >= 0 && at < track.finishedPosition && id !== walking,
      };
    }),
  );
  const cells = Map.groupBy(
    pawns.filter(({ shared }) => shared),
    ({ spot }) => cellOf(spot),
  );
  // The board turns, not what stands on it: the shift stays the same.
  const place = (spot: Spot, shift: Spot, layer?: number) => {
    const at = turned(spot, angle);
    const x = at.x + shift.x;
    const z = at.z + shift.z;
    return {
      "--x": x,
      "--z": z,
      zIndex: layer ?? 200 + Math.round(z * 10),
    } as CSSProperties;
  };
  const picture = boardImage(playerCount, variant);

  return (
    <div ref={root} role="group" aria-label="Plateau de Ludo" className={styles.plateau}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already at its size */}
      <img
        src={picture}
        alt=""
        draggable={false}
        className={styles.bois}
      />
      {turns > 0 && (
        <>
          {/* The wood keeps its light, the medal stays straight. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- already at its size */}
          <img
            src={picture}
            alt=""
            draggable={false}
            style={{ "--angle": `${angle}rad`, clipPath: insideOf(arms) } as CSSProperties}
            className={cn(styles.bois, styles.tapis)}
          />
          {/* eslint-disable-next-line @next/next/no-img-element -- already at its size */}
          <img
            src={picture}
            alt=""
            draggable={false}
            style={{ "--medaille": INSIDE[arms].medal } as CSSProperties}
            className={cn(styles.bois, styles.medaille)}
          />
        </>
      )}
      {pawns.map((pawn) => {
        const { id, player, index, at, spot, shared } = pawn;
        const pile = shared ? (cells.get(cellOf(spot)) ?? []) : [];
        const shift = shiftOf(pile.indexOf(pawn), pile.length);
        const choice =
          player === current
            ? choices.find(({ move }) => move.pieceIndex === index)
            : undefined;
        return (
          <button
            key={id}
            type="button"
            data-pion={id}
            disabled={!choice}
            style={place(spot, shift)}
            onClick={(event) => {
              giveKeysBack(event);
              onChoose(index);
            }}
            aria-label={[
              `Pion ${index + 1} ${isMe(player) ? "à toi" : ofName(player.name)}, ${
                at < 0
                  ? "dans sa base"
                  : at >= track.finishedPosition
                    ? "arrivé"
                    : at >= track.homeColumnStart
                      ? `couloir, case ${at - track.homeColumnStart + 1} sur 6`
                      : `case ${at + 1}`
              }`,
              choice && describe(choice, playerCount),
            ]
              .filter(Boolean)
              .join(". ")}
            className={cn(
              styles.pion,
              pile.length > 1 && styles.pile,
              choice && styles.jouable,
              at >= track.finishedPosition && styles.arrive,
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- already at its size */}
            <img src="/ludo/ombre.webp" alt="" draggable={false} />
            <PawnImage color={player.color} className={styles.corps} />
            {choice && (
              <b aria-hidden className={styles.numero}>
                {index + 1}
              </b>
            )}
          </button>
        );
      })}
      {current &&
        choices.filter(({ told }) => told).map(({ move, victims }) => {
          const spot = spotOf(move.toPosition, current.color, move.pieceIndex, playerCount);
          return (
            <span
              key={move.pieceIndex}
              aria-hidden
              style={place(spot, { x: 0, z: 0 }, 1)}
              className={cn(
                styles.cible,
                victims.length > 0
                  ? styles.prise
                  : move.finishes
                    ? styles.fin
                    : cells.has(cellOf(spot)) && styles.occupe,
              )}
            />
          );
        })}
    </div>
  );
}
