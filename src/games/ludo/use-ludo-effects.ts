"use client";

import { useEffect, useEffectEvent, useRef, type RefObject } from "react";

import { animate, effects, GOLD, hop, pop, shake, spotOn } from "@/lib/game-effects";
import { playNow, SOUNDS } from "@/lib/game-sounds";

import type { LudoColor } from "./data/track";
import { spotOf, turned } from "./pieces";
import type { Player } from "./types/game";
import { isStill, ROLL_MS, STEP_MS, type LudoShow } from "./use-ludo-show";
import { getTrack } from "./utils/positionUtils";

export const PAWN_LIGHTS: Record<LudoColor, string> = {
  yellow: "#ffc21a",
  red: "#e8261d",
  blue: "#1f77e6",
  green: "#17a34a",
  orange: "#ff8a1f",
  purple: "#8f4be0",
  pink: "#ff6fae",
  turquoise: "#18b8b0",
};
const WHITE = "#fffdf7";
/** From five players a cell is small: the effect stays readable. */
const sizeOf = (u: number) => Math.max(u, 21);

/** What is seen and heard of the board. It only reads what is being shown. */
export function useLudoEffects(
  root: RefObject<HTMLElement | null>,
  {
    show,
    players,
    playerCount,
    angle,
  }: { show: LudoShow; players: readonly Player[]; playerCount: number; angle: number },
) {
  const { roll, walk, last, seen } = show;

  const ownerOf = (id: string) => {
    const player = players.find(({ pieces }) => pieces.some((piece) => piece.id === id));
    return player && { player, index: player.pieces.findIndex((piece) => piece.id === id) };
  };
  /** The middle of a cell on the window: the pawn itself is still on its way. */
  const place = (board: HTMLElement, color: LudoColor, index: number, position: number) => {
    const style = getComputedStyle(board);
    const read = (name: string) => Number.parseFloat(style.getPropertyValue(name));
    const { left, top, width } = board.getBoundingClientRect();
    const u = width / read("--l");
    const { x, z } = turned(spotOf(position, color, index, playerCount), angle);
    return {
      x: left + (read("--cx") + x) * u,
      y: top + (read("--cy") + z * 0.8988) * u,
      size: sizeOf(u),
    };
  };

  /* The die ------------------------------------------------------------------- */

  const inTheAir = useRef<typeof roll>(null);
  useEffect(() => {
    if (roll?.rolling) {
      if (inTheAir.current === roll) return;
      inTheAir.current = roll;
      if (!isStill()) playNow(SOUNDS.diceRolls(ROLL_MS / 1_000));
      return;
    }
    const thrown = inTheAir.current;
    inTheAir.current = null;
    // Without a walk either, a new game has begun.
    if (thrown && (roll || walk)) stopDice(thrown.value, thrown.nothing);
  }, [roll, walk]);

  /* The pawns ----------------------------------------------------------------- */

  const before = useRef(seen);
  const low = useRef(false);
  const step = useEffectEvent(() => {
    const old = before.current;
    before.current = seen;
    const board = root.current;
    const owner = walk && ownerOf(walk.piece);
    if (!board || !owner || old[walk.piece] === seen[walk.piece]) return;
    const { color } = owner.player;
    const { x, y, size } = place(board, color, owner.index, seen[walk.piece]);
    const light = PAWN_LIGHTS[color];

    if (old[walk.piece] === -1) {
      effects.burst(x, y, size * 1.05, 12, [light, WHITE], STEP_MS);
      effects.ring(x, y, size * 0.6, size * 0.55, light, 480, STEP_MS);
      return playNow(SOUNDS.leaves, 60);
    }
    const [shadow, body] = board.querySelectorAll(`[data-pion="${CSS.escape(walk.piece)}"] img`);
    hop(body, size * 0.28, STEP_MS);
    animate(
      shadow,
      [
        { opacity: 1 },
        { opacity: 0.25, offset: 0.3 },
        { opacity: 0.25, offset: 0.7 },
        { opacity: 1 },
      ],
      STEP_MS,
    );
    effects.glow(x, y, size * 0.72, light, 340, 0.45, STEP_MS * 0.6);
    low.current = !low.current;
    playNow(SOUNDS.step(low.current));
  });
  useEffect(() => step(), [seen]);

  const arrive = useEffectEvent(({ piece, from, taken, finished }: NonNullable<typeof last>) => {
    const board = root.current;
    const owner = ownerOf(piece);
    if (!board || !owner) return;
    const { player, index } = owner;
    const light = PAWN_LIGHTS[player.color];
    const position = player.pieces[index].position;
    const { x, y, size } = place(board, player.color, index, position);

    if (finished) {
      const home = player.pieces.filter((pawn) => pawn.position === position).length;
      const unit = size * 1.2;
      effects.burst(x, y, unit, 18, [GOLD, light, "#fff0cf"]);
      effects.ring(x, y, unit * 0.7, unit * 0.65, GOLD, 620);
      effects.words(x, y - unit, Math.max(unit, 30), `${home} sur ${player.pieces.length}`);
      const points = document.querySelectorAll(`[data-joueur="${player.color}"] [data-plein]`);
      pop(points[points.length - 1], 1.5, 380, 200);
      // The last one is followed by the end.
      if (home < player.pieces.length) playNow(SOUNDS.home(home));
      return;
    }

    for (const id of taken) {
      const victim = ownerOf(id);
      if (!victim) continue;
      const color = PAWN_LIGHTS[victim.player.color];
      const base = place(board, victim.player.color, victim.index, -1);
      effects.sparks(x, y, size * 1.25, 14, [color, WHITE, GOLD]);
      effects.ring(x, y, size * 0.8, size * 0.7, "#ff8d7d");
      effects.trail(x, y, base.x, base.y, size * 1.3, 620, color);
      effects.ring(base.x, base.y, size * 0.6, size * 0.55, color, 460, 380);
    }
    if (taken.length > 0) {
      shake(board);
      return playNow(SOUNDS.sentBack);
    }

    const track = getTrack(playerCount);
    if (
      from >= 0 &&
      position < track.homeColumnStart &&
      track.isSafeCell(track.ringIndexOf(player.color, position))
    ) {
      effects.ring(x, y, size * 0.62, size * 0.56, "#ffffff", 560, 40);
      effects.ring(x, y, size * 0.5, size * 0.45, "#8f74ff", 640, 130);
      playNow(SOUNDS.safe, 60);
    }
  });
  useEffect(() => {
    if (!last) return;
    // The pawn still slides to its last cell.
    const timer = window.setTimeout(() => arrive(last), isStill() ? 0 : STEP_MS);
    return () => window.clearTimeout(timer);
  }, [last]);
}

/** It bounces and stops on its number. */
function stopDice(value: number, nothing: boolean) {
  // One in the card, one under the board: only one is seen.
  const dice = [...document.querySelectorAll("[data-de]")].find(
    (element) => element.getClientRects().length > 0,
  );
  playNow(SOUNDS.diceStops);
  if (dice) {
    hop(dice, 9, 240);
    pop(dice, 1.14, 260);
    if (value === 6) {
      const { x, y, u } = spotOn(dice);
      effects.sparks(x, y, u * 0.5, 14);
      effects.ring(x, y, u * 0.5, u * 0.5);
    }
  }
  if (value === 6) playNow(SOUNDS.six, 40);
  if (nothing) playNow(SOUNDS.nothing, value === 6 ? 420 : 120);
}
