import type { CSSProperties } from "react";

import type { PlayerJail } from "@/components/game-frame/player-label";
import { cn } from "cn";

import { LUDO_PALETTE } from "../data/track";
import { headsOf, type Rect } from "../layout";
import { pawnImage } from "../labels";
import styles from "./ludo.module.css";

export const inPixels = ({ x, y, w, h }: Rect): CSSProperties => ({
  left: x,
  top: y,
  width: w,
  height: h,
});

/** From this many, they are also written. */
const WRITTEN = 5;

/** The iron in front of the pawns: it slides up when somebody comes in or out. */
function Bars({ bars }: { bars: readonly number[] }) {
  return (
    <span className={styles.porte}>
      <span data-grille className={styles.grille}>
        {bars.map((x) => (
          <i key={x} style={{ left: x }} />
        ))}
      </span>
    </span>
  );
}

/** The cell dug under the card of a player. Empty, there is nothing to see. */
export function Cell({ seat, room, jail, className }: { seat: number; room: Rect; jail: PlayerJail; className?: string }) {
  const { heads, bars } = headsOf(room, jail.prisoners.length);
  return (
    <span
      data-cachot={LUDO_PALETTE[seat]}
      style={inPixels(room)}
      className={cn(styles.cachot, jail.choice && styles.leve, className)}
    >
      <span className={styles.pierre} />
      {heads
        .map((head, index) => ({ ...head, ...jail.prisoners[index] }))
        // Those behind are painted first.
        .sort((a, b) => Number(b.behind) - Number(a.behind))
        .map(({ id, seat: owner, mine, x, y, size }) => (
          <span
            key={id}
            data-prisonnier={id}
            style={{ left: x, top: y, width: size, height: size }}
            className={cn(styles.tete, mine && styles.mien)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- already at its size */}
            <img src={pawnImage(LUDO_PALETTE[owner])} alt="" draggable={false} />
          </span>
        ))}
      <Bars bars={bars} />
      {jail.prisoners.length >= WRITTEN && (
        <b data-nombre className={styles.nombre}>
          {jail.prisoners.length}
        </b>
      )}
    </span>
  );
}

/** Where a phone hides the cells: the bars only fall over the card while a pawn goes by. */
export function PassingCell({ seat, w, h }: { seat: number; w: number; h: number }) {
  const size = Math.min(52, h - 14);
  return (
    <span
      data-cachot={LUDO_PALETTE[seat]}
      data-passage
      style={{ left: 0, top: 0, width: w, height: h }}
      className={cn(styles.cachot, styles.passage)}
    >
      <span className={styles.pierre} />
      <span
        data-passager
        style={{ left: (w - size) / 2, top: h - 6 - size * 0.91, width: size, height: size }}
        className={styles.tete}
      />
      <Bars bars={[1, 2, 3, 4].map((rank) => (w * rank) / 5)} />
    </span>
  );
}

/** The same cell, for the rules. */
export function JailImage({ className }: { className?: string }) {
  const room = { x: 0, y: 0, w: 48, h: 40 };
  const prisoners = [1, 0].map((seat) => ({ id: String(seat), seat, name: "", mine: false }));
  return (
    <span aria-hidden className={cn(styles.exemple, className)}>
      <Cell seat={0} room={room} jail={{ prisoners, kept: [] }} />
    </span>
  );
}
