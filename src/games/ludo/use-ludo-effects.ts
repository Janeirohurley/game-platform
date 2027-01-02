"use client";

import { useEffect, useEffectEvent, useLayoutEffect, useRef, type RefObject } from "react";

import { animate, effects, effectsOn, GOLD, hop, pop, shake } from "@/lib/game-effects";
import { playNow, SOUNDS } from "@/lib/game-sounds";

import { EDGES } from "./components/dice-physics";
import { DiceView, type BoardPlace } from "./components/dice-view";
import type { LudoColor, LudoVariant } from "./data/track";
import { pawnImage } from "./labels";
import { cornersOf, JAILED, spotOf, turned, type Spot } from "./pieces";
import type { Player } from "./types/game";
import styles from "./components/ludo.module.css";
import { isStill, STEP_MS, type LudoShow } from "./use-ludo-show";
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

/** One in the card, one under the board: only one is seen. */
const seenDie = () =>
  [...document.querySelectorAll<HTMLElement>("[data-de]")].find(
    (element) => element.getClientRects().length > 0,
  ) ?? null;

/** What is seen and heard of the board. It only reads what is being shown. */
export function useLudoEffects(
  root: RefObject<HTMLElement | null>,
  {
    show,
    players,
    playerCount,
    variant,
    angle,
  }: {
    show: LudoShow;
    players: readonly Player[];
    playerCount: number;
    variant?: LudoVariant;
    angle: number;
  },
) {
  const { roll, walk, last, seen, hand, out, back } = show;

  const ownerOf = (id: string) => {
    const player = players.find(({ pieces }) => pieces.some((piece) => piece.id === id));
    return player && { player, index: player.pieces.findIndex((piece) => piece.id === id) };
  };
  /** The middle of a cell on the window: the pawn itself is still on its way. */
  const place = (board: HTMLElement, spot: Spot) => {
    const style = getComputedStyle(board);
    const read = (name: string) => Number.parseFloat(style.getPropertyValue(name));
    const { left, top, width } = board.getBoundingClientRect();
    const u = width / read("--l");
    const { x, z } = turned(spot, angle);
    return {
      x: left + (read("--cx") + x) * u,
      y: top + (read("--cy") + z * 0.8988) * u,
      size: sizeOf(u),
      /** The width of a pawn there. */
      wide: u * read("--pion"),
    };
  };

  /* The die ------------------------------------------------------------------- */

  const die = useRef<DiceView>(null);
  const boardPlace = useRef<() => BoardPlace | null>(() => null);
  useLayoutEffect(() => {
    boardPlace.current = () => {
      const board = root.current;
      if (!board) return null;
      const { x, y } = place(board, { x: 0, z: 0 });
      const u = board.getBoundingClientRect().width / Number.parseFloat(getComputedStyle(board).getPropertyValue("--l"));
      return { x, y, u, edge: EDGES[cornersOf(playerCount).length], angle };
    };
  });
  useLayoutEffect(() => {
    const view = new DiceView(seenDie, () => boardPlace.current(), ({ force, border }) =>
      playNow(SOUNDS.diceHits(force, border)),
    );
    die.current = view;
    // The board moves once the frame has found its new places.
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => (frame = requestAnimationFrame(view.resized)));
    });
    const board = root.current;
    if (board) observer.observe(board);
    if (board?.parentElement) observer.observe(board.parentElement);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      view.stop();
    };
  }, [root]);

  // In its card: nothing is drawn any more.
  const home = !hand && !out;
  useLayoutEffect(() => {
    if (home) die.current?.stop();
  }, [home]);

  const shakeIt = useEffectEvent((power: () => number) => die.current?.shake(show.face, power));
  useEffect(() => {
    if (!hand || isStill()) return;
    shakeIt(hand.power);
    let timer = 0;
    const knock = () => {
      playNow(SOUNDS.diceShakes(hand.power()));
      timer = window.setTimeout(knock, 105 - 50 * hand.power());
    };
    timer = window.setTimeout(knock, 60);
    return () => window.clearTimeout(timer);
  }, [hand]);

  const comeBack = useEffectEvent(() => void die.current?.back(show.face));
  // Before the card of the next player is painted with its die.
  useLayoutEffect(() => {
    if (back) comeBack();
  }, [back]);

  const inTheAir = useRef<typeof roll>(null);
  useEffect(() => {
    if (roll?.rolling) {
      if (inTheAir.current === roll) return;
      inTheAir.current = roll;
      if (roll.thrown && !isStill()) void die.current?.throw(roll.thrown);
      return;
    }
    const thrown = inTheAir.current;
    inTheAir.current = null;
    // Without a walk either, a new game has begun.
    if (thrown && (roll || walk)) stopDice(thrown.value, thrown.nothing, die.current?.place ?? null);
  }, [roll, walk]);

  /* The pawns ----------------------------------------------------------------- */

  /** In whose cell each pawn was last seen: the state forgets it at once. */
  const kept = useRef<Record<string, LudoColor | undefined>>({});
  const leave = useEffectEvent((piece: string) => {
    const board = root.current;
    const owner = ownerOf(piece);
    const cell = cellOf(kept.current[piece]);
    if (!board || !owner || !cell) return;
    const { color } = owner.player;
    free(cell, piece, color, place(board, spotOf(-1, color, owner.index, playerCount)));
    playNow(SOUNDS.freed);
  });
  const freed = walk?.from === JAILED ? walk.piece : null;
  useLayoutEffect(() => {
    if (freed) leave(freed);
  }, [freed]);
  useEffect(() => {
    const now = players.flatMap(({ pieces }) => pieces.map(({ id, jailedBy }) => [id, jailedBy]));
    kept.current = Object.fromEntries(now);
  }, [players]);

  const before = useRef(seen);
  const low = useRef(false);
  const step = useEffectEvent(() => {
    const old = before.current;
    before.current = seen;
    const board = root.current;
    const owner = walk && ownerOf(walk.piece);
    if (!board || !owner || old[walk.piece] === seen[walk.piece]) return;
    const { color } = owner.player;
    const { x, y, size } = place(
      board,
      spotOf(seen[walk.piece], color, owner.index, playerCount),
    );
    const light = PAWN_LIGHTS[color];

    if (old[walk.piece] === JAILED) {
      // It is still in the air: see `leave`.
      const left = LANDS_MS - STEP_MS;
      for (const part of board.querySelectorAll(`[data-pion="${CSS.escape(walk.piece)}"] img`)) {
        hideUntil(part, left);
        animate(part, [{ scale: 0.9 }, { scale: 1 }], SETTLE_MS, { delay: left });
      }
      return effects.ring(x, y, size * 0.6, size * 0.55, light, 480, left);
    }
    if (old[walk.piece] < 0) {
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
    // On a large table somebody always walks: lit at each step, a phone heats.
    if (playerCount <= 4) effects.glow(x, y, size * 0.72, light, 340, 0.45, STEP_MS * 0.6);
    low.current = !low.current;
    playNow(SOUNDS.step(low.current));
  });
  useEffect(() => step(), [seen]);

  /* A taken pawn leaves the board at once: what flies takes its place before the
     screen is painted, waits for the other one to arrive, then goes in the cell. */
  const capture = useEffectEvent(({ piece, taken }: NonNullable<typeof last>) => {
    const board = root.current;
    const taker = ownerOf(piece);
    if (!board || !taker) return;
    const { color, pieces } = taker.player;
    const from = place(board, spotOf(pieces[taker.index].position, color, taker.index, playerCount));
    const caught = taken.flatMap((id) => {
      const victim = ownerOf(id)?.player;
      const cell = cellOf(victim?.pieces.find((pawn) => pawn.id === id)?.jailedBy);
      return victim && cell ? [{ id, color: victim.color, cell }] : [];
    });
    if (caught.length > 0) lockUp(caught, from, STEP_MS);
  });
  useLayoutEffect(() => {
    if (last && last.taken.length > 0) capture(last);
  }, [last]);

  const arrive = useEffectEvent(({ piece, from, taken, finished }: NonNullable<typeof last>) => {
    const board = root.current;
    const owner = ownerOf(piece);
    if (!board || !owner) return;
    const { player, index } = owner;
    const light = PAWN_LIGHTS[player.color];
    const position = player.pieces[index].position;
    const { x, y, size } = place(board, spotOf(position, player.color, index, playerCount));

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
      effects.sparks(x, y, size * 1.25, 14, [color, WHITE, GOLD]);
      effects.ring(x, y, size * 0.8, size * 0.7, "#ff8d7d");
      if (victim.player.pieces[victim.index].jailedBy) continue;
      const base = place(board, spotOf(-1, victim.player.color, victim.index, playerCount));
      effects.trail(x, y, base.x, base.y, size * 1.3, 620, color);
      effects.ring(base.x, base.y, size * 0.6, size * 0.55, color, 460, 380);
    }
    if (taken.length > 0) {
      shake(board);
      const jailed = taken.filter((id) => players.some(({ pieces }) => pieces.some((pawn) => pawn.id === id && pawn.jailedBy)));
      return playNow(jailed.length > 0 ? SOUNDS.jailed(jailed.length, LANDS_MS / 1_000, FLIGHT_MS / 1_000) : SOUNDS.sentBack);
    }

    const track = getTrack(playerCount, variant);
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

/* In and out of a cell ---------------------------------------------------------- */

const SWELL_MS = 140;
const FLIGHT_MS = 520;
const LANDS_MS = SWELL_MS + FLIGHT_MS;
const SETTLE_MS = 120;
/** How long a phone shows the cell it usually hides. */
const STAY_MS = 620;
const MARK_MS = 1_200;
/** The bars slide almost all the way up. */
const UP = "0 calc(-100% + 9px)";

/** Where a pawn stands: its foot, and the width of its picture. */
interface Stop {
  x: number;
  y: number;
  wide: number;
}

const cellOf = (color?: LudoColor) =>
  color ? document.querySelector<HTMLElement>(`[data-cachot="${color}"]`) : null;

/** Where it will be once its card has finished sliding: a flight lasts longer. */
function restOf(element: Element) {
  const { left, top, width, height } = element.getBoundingClientRect();
  const card = element.closest("[data-joueur]");
  const { e, f } = new DOMMatrix(card ? getComputedStyle(card).transform : "none");
  return { left: left - e, top: top - f, width, height };
}

/** The foot of a pawn is at 65 % of its picture. */
function stopOf(pawn: Element): Stop {
  const { left, top, width, height } = restOf(pawn);
  return { x: left + width / 2, y: top + height * 0.65, wide: width };
}

const hideUntil = (element: Element | null, delay: number) =>
  animate(element, [{ opacity: 0 }, { opacity: 1 }], 1, { delay, fill: "backwards" });

/** A full screen only shows what is inside it. */
const over = () => document.fullscreenElement ?? document.body;

/** Nothing moves on this device: a white circle says from where to where. */
function mark(...stops: Stop[]) {
  for (const { x, y, wide } of stops) {
    const circle = document.createElement("span");
    circle.className = styles.repere;
    const size = wide * 1.1;
    circle.style.cssText = `width:${size}px;height:${size}px;transform:translate(${x - size / 2}px,${y - size * 0.6}px)`;
    over().append(circle);
    window.setTimeout(() => circle.remove(), MARK_MS);
  }
}

/** A pawn jumps from one place to the other, over everything: a bell, a little larger at its top. */
function fly(color: LudoColor, from: Stop, to: Stop, delay: number, stay = 0) {
  const pawn = document.createElement("img");
  pawn.src = pawnImage(color);
  pawn.alt = "";
  pawn.className = styles.vol;
  pawn.style.width = `${from.wide}px`;
  over().append(pawn);

  const high = Math.min(90, 24 + 0.22 * Math.hypot(to.x - from.x, to.y - from.y));
  const at = (t: number, grown: number) => {
    const eased = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
    const x = from.x + (to.x - from.x) * eased - from.wide / 2;
    const y = from.y + (to.y - from.y) * eased - high * 4 * t * (1 - t) - from.wide * 0.65;
    const scale = (1 + (to.wide / from.wide - 1) * eased) * grown;
    return `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;
  };
  const whole = SWELL_MS + FLIGHT_MS + stay;
  const frames = Array.from({ length: 13 }, (_, index) => {
    const t = index / 12;
    return {
      transform: at(t, 1 + 0.22 * Math.sin(Math.PI * t)),
      offset: (SWELL_MS + FLIGHT_MS * t) / whole,
    };
  });
  pawn.animate(
    [
      { transform: at(0, 1), offset: 0 },
      { transform: at(0, 1.22), offset: (SWELL_MS * 0.5) / whole },
      ...frames,
      ...(stay ? [{ transform: at(1, 1), offset: 1 }] : []),
    ],
    { duration: whole, delay, fill: "both" },
  ).onfinish = () => pawn.remove();
}

/** The iron falls back, bounces, and its bars go on shaking: it is not very solid. */
function slam(cell: Element, delay: number) {
  const iron = cell.querySelector("[data-grille]");
  animate(
    iron,
    [
      { translate: UP, easing: "ease-in" },
      { translate: "0 0", offset: 0.62, easing: "ease-out" },
      { translate: "0 -3px", offset: 0.8, easing: "ease-in" },
      { translate: "0 0" },
    ],
    160,
    { delay, easing: "linear", fill: "backwards" },
  );
  const bars = [...(iron?.children ?? [])];
  bars.forEach((bar, rank) => {
    const way = rank % 2 ? 1 : -1;
    animate(
      bar,
      [3.2, -2.4, 1.6, -0.9, 0].map((turn) => ({ rotate: `${turn * way}deg`, transformOrigin: "50% 0" })),
      340,
      { delay: delay + 100 + rank * 12 },
    );
  });
  // One of them comes off its stone, hangs, and goes back in place.
  const loose = bars[Math.floor(bars.length / 2)];
  animate(
    loose,
    [
      { translate: "0 0", rotate: "0deg" },
      { translate: "0 5px", rotate: "13deg", offset: 0.25 },
      { translate: "0 5px", rotate: "-7deg", offset: 0.5 },
      { translate: "0 3px", rotate: "3deg", offset: 0.75 },
      { translate: "0 0", rotate: "0deg" },
    ].map((frame) => ({ ...frame, transformOrigin: "50% 0" })),
    520,
    { delay: delay + 100 },
  );
}

const lift = (cell: Element, delay: number, until: number) =>
  animate(
    cell.querySelector("[data-grille]"),
    [
      { translate: "0 0", offset: 0 },
      { translate: UP, offset: Math.min(1, SWELL_MS / (until - delay)) },
      { translate: UP, offset: 1 },
    ],
    until - delay,
    { delay, easing: "linear" },
  );

/** The pawns taken by one move go in the same cell, one after the other. */
function lockUp(caught: { id: string; color: LudoColor; cell: HTMLElement }[], from: Stop, start: number) {
  const [{ cell }] = caught;
  const passing = cell.querySelector<HTMLElement>("[data-passager]");
  const places = caught.map(({ id }) => passing ?? cell.querySelector(`[data-prisonnier="${CSS.escape(id)}"]`));
  const stops = places.map((spot) => stopOf(spot ?? cell));
  if (!effectsOn()) return mark(from, stops[0]);

  const end = start + LANDS_MS + (caught.length - 1) * FLIGHT_MS;
  const wasEmpty = !passing && cell.querySelectorAll("[data-prisonnier]").length === caught.length;
  if (passing) show(cell, start + SWELL_MS, end + STAY_MS);
  else if (wasEmpty) {
    const way = cell.offsetLeft > 0 ? "0 1" : "1 0";
    animate(cell, [{ scale: way }, { scale: "1 1" }], 180, { delay: start + SWELL_MS, fill: "backwards" });
  }
  lift(cell, start + 380, end);
  slam(cell, end);

  caught.forEach(({ color }, rank) => {
    const delay = start + rank * FLIGHT_MS;
    const lands = delay + LANDS_MS;
    fly(color, from, stops[rank], delay, passing ? SETTLE_MS : 0);
    if (passing) {
      window.setTimeout(() => (passing.style.backgroundImage = `url(${pawnImage(color)})`), lands - 20);
    } else hideUntil(places[rank], lands);
    animate(places[rank], [{ translate: "0 -5px" }, { translate: "0 0" }], SETTLE_MS, { delay: lands, easing: "ease-in" });
  });

  const { left, top, width, height } = restOf(cell);
  effects.land(left + width / 2, top + height - 8, Math.min(width, 90) * 0.5, "#b9b2c9", end, 10);
  shake(cell.closest("[data-joueur]"), 3, end);
  // Those already inside jump with fright.
  for (const other of cell.querySelectorAll("[data-prisonnier]")) {
    if (places.includes(other)) continue;
    animate(other, [{ translate: "0 0" }, { translate: "0 -4px", offset: 0.4 }, { translate: "0 0" }], 220, { delay: end + 30 });
  }
  pop(cell.querySelector("[data-nombre]"), 1.35, 260, end);
}

/** A hidden cell comes over its card, then goes away. */
const show = (cell: Element, from: number, until: number) =>
  animate(
    cell,
    [
      { opacity: 0, offset: 0 },
      { opacity: 1, offset: 120 / (until - from + 160) },
      { opacity: 1, offset: 1 - 160 / (until - from + 160) },
      { opacity: 0, offset: 1 },
    ],
    until - from + 160,
    { delay: from },
  );

/** A pawn goes back to its base. Its cell may be gone at once: a copy of it ends the show. */
function free(cell: HTMLElement, id: string, color: LudoColor, to: Stop) {
  const passing = cell.querySelector<HTMLElement>("[data-passager]");
  const pawn = passing ?? cell.querySelector(`[data-prisonnier="${CSS.escape(id)}"]`);
  const from = stopOf(pawn ?? cell);
  if (!effectsOn()) return mark(from, to);

  let seen = cell;
  const falls = SWELL_MS * 2;
  if (passing) {
    passing.style.backgroundImage = `url(${pawnImage(color)})`;
    show(cell, 0, falls + 420);
    animate(passing, [{ opacity: 1 }, { opacity: 0 }], 1, { delay: SWELL_MS, fill: "forwards" });
    window.setTimeout(() => (passing.style.backgroundImage = ""), falls + 420);
  } else if (cell.querySelectorAll("[data-prisonnier]").length === 1) {
    seen = cell.cloneNode(true) as HTMLElement;
    seen.removeAttribute("data-cachot");
    cell.after(seen);
    const way = cell.offsetLeft > 0 ? "0 1" : "1 0";
    animate(seen, [{ scale: "1 1" }, { scale: way }], 160, { delay: falls + 160, fill: "forwards" });
    window.setTimeout(() => seen.remove(), falls + 330);
    hideAfter(seen.querySelector("[data-prisonnier]"), SWELL_MS);
  } else hideAfter(pawn, SWELL_MS);
  lift(seen, 0, falls);
  slam(seen, falls);
  fly(color, from, to, 0);
}

const hideAfter = (element: Element | null, delay: number) =>
  animate(element, [{ opacity: 0 }, { opacity: 0 }], 400, { delay });

/** It has stopped on its number, or on nothing. */
function stopDice(value: number | null, nothing: boolean, spot: DiceView["place"]) {
  if (value === null) {
    playNow(SOUNDS.nothing);
    if (spot) effects.ring(spot.x, spot.y, spot.unit * 1.9, spot.unit * 1.9, "#e23a2b", 700);
    return;
  }
  playNow(SOUNDS.diceStops);
  if (value === 6) {
    playNow(SOUNDS.six, 40);
    if (spot) {
      effects.sparks(spot.x, spot.y, spot.unit * 1.7, 14);
      effects.ring(spot.x, spot.y, spot.unit * 1.7, spot.unit * 1.7);
    }
  }
  if (nothing) playNow(SOUNDS.nothing, value === 6 ? 420 : 120);
}
