"use client";

import { useEffect, useRef, type RefObject } from "react";

import { animate, effects, EFFECTS_KEY, GOLD, pop, spotOn } from "@/lib/game-effects";
import { playNow, SOUNDS } from "@/lib/game-sounds";
import { useStoredText } from "@/lib/games/stored-text";

import { tryPlace, type ClearedLines } from "../../cleared-lines";
import { dropDistance, getCells, type TetrisState } from "../../engine";

const INK = "#14170c";
/** La pile touche une de ces rangées, comptées du haut : le bord rougit. */
const HIGH_ROWS = 5;

/**
 * Ce qu'on voit et entend en plus, trouvé en comparant l'état d'avant et
 * celui d'après, comme pour l'éclat des lignes : ça marche aussi avec ce que
 * le serveur envoie. Rien ne passe sur le plateau ni sur la pièce suivante,
 * sauf le trait d'une pièce lâchée.
 */
export function useConsoleEffects(
  root: RefObject<HTMLElement | null>,
  {
    game,
    who,
    flash,
    audible,
  }: { game: TetrisState; who?: string; flash: ClearedLines | null; audible: boolean },
) {
  const find = (name: string) => root.current?.querySelector<HTMLElement>(`[${name}]`);

  useEffect(
    () =>
      effects.protect(() => [
        ...(root.current?.querySelectorAll("[data-plateau], [data-suivante]") ?? []),
      ]),
    [root],
  );

  /* Les lignes pleines. */
  useEffect(() => {
    const board = find("data-plateau");
    if (!flash || !board) return;
    const four = flash.rows.length === 4;
    const { left, right } = board.getBoundingClientRect();
    for (const row of flash.rows) {
      const { top, height } = board.children[row].getBoundingClientRect();
      const middle = top + height / 2;
      effects.pixels(right + 2, middle, height, 1, four ? 7 : 5);
      effects.pixels(left - 2, middle, height, -1, four ? 7 : 5);
    }
    pop(find("data-gain"), 1.14, 300);
    if (!four) return;
    // Couché, le téléphone n'a pas la place du titre.
    const title = find("data-titre");
    const { x, y } = title?.getClientRects().length
      ? spotOn(title)
      : { x: (left + right) / 2, y: board.getBoundingClientRect().top };
    effects.words(x, y + 4, 46, "4 lignes !");
    effects.sparks(x, y, 30, 16, [GOLD, "#ffffff", "#4652f3"]);
    if (audible) playNow(SOUNDS.fourLines, 60);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- un éclat, une fois
  }, [flash]);

  /* Une pièce lâchée, un niveau de plus. */
  const before = useRef({ game, who });
  useEffect(() => {
    const { game: old, who: seen } = before.current;
    before.current = { game, who };
    if (seen !== who || old === game || game.lines < old.lines) return;

    if (game.level > old.level) {
      const level = find("data-niveau");
      if (level) {
        const { x, y } = spotOn(level.firstElementChild ?? level);
        pop(level, 1.5, 520);
        effects.ring(x, y, 20, 16, INK, 520);
        effects.ring(x, y, 20, 16, INK, 520, 180);
      }
      if (audible) playNow(SOUNDS.level, 240);
    }

    const distance = dropDistance(old.board, old.current);
    const landed = { ...old.current, y: old.current.y + distance };
    // Toute seule ou poussée, elle ne descend que d'une case à la fois.
    if (distance >= 2 && tryPlace(old, game, landed)) drawFall(root.current, old, distance);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chaque état, une fois
  }, [game, who]);

  const high =
    game.status === "playing" &&
    !flash &&
    game.board.slice(0, HIGH_ROWS).some((row) => row.some((cell) => cell !== 0));
  return { high, still: useStoredText(EFFECTS_KEY) === "non" };
}

/** Un trait par colonne, dans les cases vides que la pièce a traversées. */
function drawFall(root: HTMLElement | null, { current }: TetrisState, distance: number) {
  const board = root?.querySelector("[data-plateau]");
  const lines = root?.querySelectorAll<HTMLElement>("[data-trait]");
  if (!board || !lines) return;
  const columns = new Map<number, number[]>();
  for (const [x, y] of getCells(current)) columns.set(x, [...(columns.get(x) ?? []), y]);

  [...columns].forEach(([x, heights], index) => {
    const from = Math.max(0, Math.max(...heights) + 1);
    const to = Math.min(...heights) + distance - 1;
    if (to < from) return;
    const first = board.children[from].children[x] as HTMLElement;
    const last = board.children[to].children[x] as HTMLElement;
    const { style } = lines[index];
    style.left = `${first.offsetLeft}px`;
    style.top = `${first.offsetTop}px`;
    style.width = `${first.offsetWidth}px`;
    style.height = `${last.offsetTop + last.offsetHeight - first.offsetTop}px`;
    animate(lines[index], [{ opacity: 0.8 }, { opacity: 0 }], 160);
  });
}
