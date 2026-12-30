"use client";

import { useEffect, useRef, type CSSProperties } from "react";

import { cn } from "cn";

import {
  canCapture,
  isPlayable,
  landing,
  otherSide,
  PEBBLES,
  type Side,
} from "../engine";
import { pitLabel, type Names } from "../labels";
import { handSpot, pebbleSpot, pitSpot, TALL, WIDE, WIDE_QUERY, type Spot } from "../placement";
import type { Settings } from "../settings";
import type { IkibuguzoTable, View } from "../table";
import { REDUCED, useMedia } from "../use-media";
import styles from "./ikibuguzo.module.css";
import { useBoardEffects } from "./use-board-effects";

const SIDES = [0, 1] as const;
const place = ({ x, y }: Spot) =>
  ({ "--x": x.toFixed(3), "--y": y.toFixed(3) }) as CSSProperties;
const imageOf = (id: number) => `/ikibuguzo/caillou-${((id * 5 + (id >> 3)) % 6) + 1}.webp`;

/** What a pit shows: chosen, allowed, taken… */
function markOf(view: View, side: Side, pit: number, showLanding: boolean): string | false {
  const { phase, near, hand, open, round, rules, choice, refused, last, aimed, showing } = view;
  if (phase === "prep") return side === near && hand?.pit === pit && styles.choisi;
  if (aimed?.side === side && aimed.pits.includes(pit)) return styles.pris;
  if (phase !== "play" || showing !== null || !round) return false;
  if (open && side === round.side) {
    const mine = round.board[side];
    if (refused === pit) return styles.refuse;
    if (choice === pit) return styles.choisi;
    if (choice === null && isPlayable(mine, pit, rules)) return styles.permis;
    if (choice !== null && showLanding && landing(mine, choice) === pit) {
      return mine[pit] > 0 && canCapture(round.board[otherSide(side)], pit, rules)
        ? styles.chutePrend
        : styles.chute;
    }
  }
  return choice === null && last?.side === side && last.pit === pit && styles.parti;
}

/** The wooden board, its 32 pits and its 64 pebbles. */
export function IkibuguzoBoard({
  table,
  view,
  names,
  hands,
  settings,
}: {
  table: IkibuguzoTable;
  view: View;
  names: Names;
  /** The sides played at this screen. */
  hands: readonly Side[];
  settings: Settings;
}) {
  const wide = useMedia(WIDE_QUERY);
  const still = useMedia(REDUCED);
  const shape = wide ? WIDE : TALL;
  const board = useRef<HTMLDivElement>(null);
  const { near, pebbles, hand, pace, aimed, lids, phase } = view;

  useBoardEffects(table, shape, board);
  useEffect(() => table.setStill(still), [table, still]);
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key === "Escape") table.dropChoice();
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [table]);

  const spots: (Spot & { z: number; held?: boolean; aimed?: boolean; rank?: number })[] = [];
  for (const side of SIDES) {
    pebbles[side].forEach((ids, pit) => {
      const spot = pitSpot(side, pit, near, shape);
      ids.forEach((id, rank) => {
        spots[id] = {
          ...pebbleSpot(spot, side, pit, rank, shape),
          aimed: aimed?.side === side && aimed.pits.includes(pit),
        };
      });
    });
  }
  const held = hand && pitSpot(hand.side, hand.pit, near, shape);
  if (hand && held) {
    hand.ids.forEach((id, rank) => {
      spots[id] = { ...handSpot(held, rank), z: 46, held: true, rank };
    });
  }

  return (
    <>
      <div
        ref={board}
        className={cn(styles.plateau, !settings.numbers && styles.sansNombres)}
        style={
          { "--d-trou": `${pace.pit}ms`, "--d-main": `${pace.hand}ms` } as CSSProperties
        }
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- already at its size */}
        <img
          src={`/ikibuguzo/plateau-${wide ? "large" : "haut"}.webp`}
          alt=""
          draggable={false}
          className={styles.bois}
        />
        {Array.from({ length: PEBBLES * 2 }, (_, id) => {
          const { z, held: up, aimed: seen, rank = 0, ...spot } = spots[id];
          return (
            // eslint-disable-next-line @next/next/no-img-element -- already at its size
            <img
              key={id}
              src={imageOf(id)}
              alt=""
              draggable={false}
              data-caillou={id}
              className={cn(styles.caillou, up && styles.tenu, seen && styles.vise)}
              style={{
                ...place(spot),
                zIndex: z,
                // The pebbles taken arrive one behind the other.
                transitionDelay:
                  up && pace.hand > 400 ? `${Math.min(140, rank * 16)}ms` : undefined,
              }}
            />
          );
        })}
        <div role="group" aria-label="Le plateau, 32 trous">
          {SIDES.map((turn) => (near === 0 ? otherSide(turn) : turn)).map((side) =>
            pebbles[side].map((_, index) => {
              // Read as it is seen: the front row from left to right.
              const front = index < 8 === (side === near);
              const pit = front ? (side === near ? 15 - index : index) : side === near ? index - 8 : 7 - index;
              const count = pebbles[side][pit].length;
              const spot = pitSpot(side, pit, near, shape);
              return (
                <span key={`${side}-${pit}`}>
                  <button
                    type="button"
                    data-trou={`${side}-${pit}`}
                    aria-label={pitLabel(view, side, pit, names)}
                    aria-pressed={(phase === "play" && view.choice === pit && view.round?.side === side) || undefined}
                    disabled={!hands.includes(side)}
                    onClick={() => table.touch(side, pit)}
                    className={cn(
                      styles.trou,
                      view.open && hands.includes(side) && styles.actif,
                      markOf(view, side, pit, settings.landing),
                    )}
                    style={place(spot)}
                  />
                  <span
                    aria-hidden
                    data-nombre={`${side}-${pit}`}
                    className={cn(styles.nombre, !count && styles.zero)}
                    style={place(spot)}
                  >
                    {count}
                  </span>
                </span>
              );
            }),
          )}
        </div>
        {hand && held && (
          <span
            aria-hidden
            className={styles.main}
            style={place({ x: held.x, y: held.y - 0.55 })}
          >
            {hand.ids.length}
          </span>
        )}
        {(["far", "near"] as const).map((lid) => (
          // eslint-disable-next-line @next/next/no-img-element -- already at its size
          <img
            key={lid}
            src={`/ikibuguzo/couvercle-${wide ? "large" : "haut"}.webp`}
            alt=""
            draggable={false}
            className={cn(
              styles.couvercle,
              lid === "near" && styles.couvercleBas,
              !lids[lid] && styles.ote,
            )}
          />
        ))}
      </div>
    </>
  );
}
