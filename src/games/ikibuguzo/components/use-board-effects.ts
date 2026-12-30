"use client";

import { useEffect, type RefObject } from "react";

import { animate, effects as fx, effectsOn, pop, shake } from "@/lib/game-effects";
import { playNow, playSpaced, SOUNDS } from "@/lib/game-sounds";

import { total, type Side } from "../engine";
import { pitSpot, type Shape } from "../placement";
import type { IkibuguzoTable, TableEvent } from "../table";

/** « Voir la fin » and the slow devices never wait for this. */
const MOODS = { round: "round", match: "match", lost: "lost", even: "round" } as const;

/**
 * Follows what happens at the table with the effects and the sounds of the
 * site. The game is the same without this file.
 */
export function useBoardEffects(
  table: IkibuguzoTable,
  shape: Shape,
  board: RefObject<HTMLDivElement | null>,
) {
  useEffect(() => {
    let rain: ReturnType<typeof setTimeout> | undefined;

    const follow = (event: TableEvent) => {
      const root = board.current;
      if (!root) return;
      const { near } = table.view();

      const box = root.getBoundingClientRect();
      const unit = box.width / shape.width;
      const at = (side: Side, pit: number) => {
        const spot = pitSpot(side, pit, near, shape);
        return [box.left + spot.x * unit, box.top + spot.y * unit] as const;
      };

      const pit = (side: Side, index: number) =>
        root.querySelector(`[data-trou="${side}-${index}"]`);
      const pebble = (id: number) => root.querySelector(`[data-caillou="${id}"]`);
      const growNumber = (side: Side, index: number) =>
        pop(root.querySelector(`[data-nombre="${side}-${index}"]`), 1.3, 200);
      const hop = (id: number, high: number, duration: number, delay = 0) => {
        const up = (part: number) => ({ translate: `0 ${-high * part * unit}px` });
        animate(
          pebble(id),
          [
            up(0),
            { ...up(1), offset: 0.4, easing: "ease-in" },
            { ...up(0), offset: 0.8 },
            { ...up(0.2), offset: 0.9 },
            up(0),
          ],
          duration,
          { delay },
        );
      };
      const wave = (side: Side) =>
        table.view().pebbles[side].forEach((ids, index) => {
          const delay = Math.round(pitSpot(side, index, near, shape).x) * 32;
          ids.forEach((id, k) => hop(id, 0.28, 380, delay + k * 9));
        });
      const gain = (x: number, y: number, count: number) =>
        fx.words(x, y, unit, `+${count}`);

      switch (event.type) {
        case "lift":
          playNow(SOUNDS.take(event.ids.length));
          return pop(pit(event.side, event.pit), 0.94, 160);
        case "choose":
          playNow(SOUNDS.choose);
          return event.ids.forEach((id, k) => hop(id, 0.1, 260, k * 8));
        case "refuse":
          playNow(SOUNDS.refuse);
          return animate(
            pit(event.side, event.pit),
            [{ translate: "0 0" }, { translate: "-4px 0" }, { translate: "4px 0" }, { translate: "0 0" }],
            200,
          );
        case "drop": {
          const [x, y] = at(event.side, event.pit);
          fx.glow(x, y, 0.72 * unit);
          if (!event.under) fx.dust(x, y + 0.2 * unit, unit);
          animate(
            pebble(event.id),
            [{ scale: 1.12 }, { scale: 0.86, offset: 0.72 }, { scale: 1.06, offset: 0.86 }, { scale: 1 }],
            260,
          );
          growNumber(event.side, event.pit);
          playSpaced("pebble", 55, SOUNDS.pebble(event.under, (event.id * 0.618) % 1));
          return;
        }
        case "pour": {
          playNow(SOUNDS.take(event.ids.length));
          event.ids.forEach((id, k) => hop(id, 0.12, 300, k * 14));
          fx.glow(...at(event.side, event.pit), 0.8 * unit);
          return growNumber(event.side, event.pit);
        }
        case "arrange":
          playNow(SOUNDS.take(5));
          return wave(event.side);
        case "ready":
          return playNow(SOUNDS.put);
        case "tick":
          return playNow(SOUNDS.tick);
        case "lid":
          return playNow(SOUNDS.lid);
        case "reveal":
          wave(event.side);
          for (let index = 8; index < 16; index += 2) {
            fx.dust(...at(event.side, index), unit, 4);
          }
          return;
        case "sow":
          playNow(SOUNDS.take(event.count));
          return fx.ring(...at(event.side, event.pit), 0.4 * unit, 0.5 * unit);
        case "relay":
          playNow(SOUNDS.relay(event.rank));
          return fx.ring(...at(event.side, event.pit), 0.42 * unit, 0.52 * unit, "#b79bff");
        case "capture": {
          const [hx, hy] = at(event.side, event.pit);
          const rival: Side = event.side === 0 ? 1 : 0;
          const taken = event.from.filter(({ count }) => count > 0);
          const sum = total(taken.map(({ count }) => count));
          const spots = taken.map(({ pit: index, count }) => {
            const [x, y] = at(rival, index);
            fx.sparks(x, y, unit, Math.trunc(Math.min(18, 5 + count * 1.4)));
            fx.ring(x, y, 0.42 * unit, 0.5 * unit, "#ff8d7d");
            fx.trail(x, y, hx, hy - 0.42 * unit, unit);
            return { x, y };
          });
          gain(spots[0].x, (spots[0].y + spots[spots.length - 1].y) / 2, sum);
          playNow(SOUNDS.capture(sum));
          return shake(root, Math.min(7, 1.5 + sum * 0.3));
        }
        case "stop": {
          const [x, y] = at(event.side, event.pit);
          fx.ring(x, y, 0.4 * unit, 0.48 * unit, "#ffffff", 420);
          fx.dust(x, y, unit, 7);
          return playNow(SOUNDS.put);
        }
        case "skipped":
          fx.clear();
          if (!event.captured) return;
          gain(...at(event.side, event.pit), event.captured);
          return playNow(SOUNDS.capture(event.captured));
        case "over": {
          playNow(SOUNDS[MOODS[event.mood]]);
          if (event.mood === "round") {
            return fx.sparks(
              window.innerWidth / 2,
              window.innerHeight * 0.38,
              Math.max(88, unit),
              30,
            );
          }
          if (event.mood !== "match" || !effectsOn()) return;
          // Once the window of the end is there.
          rain = setTimeout(() => {
            const images = [0, 1, 2].map((id) => pebble(id)).filter((image) => image !== null);
            fx.rain(images as HTMLImageElement[]);
          }, 150);
        }
      }
    };

    const stop = table.watch(follow);
    return () => {
      stop();
      clearTimeout(rain);
    };
  }, [table, shape, board]);
}
