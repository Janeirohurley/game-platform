import type { Metadata } from "next";
import Link from "next/link";

import ArcadeShell from "@/components/arcade-shell";
import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { cn } from "cn";
import { BoardPath } from "./board-path";
import { DRAWINGS } from "./drawings";

export const metadata: Metadata = {
  title: "Comment jouer",
  description:
    "Choisis un jeu, prends une place, attends l’accord de l’hôte, et joue.",
};

const LILITA = "font-(family-name:--font-lilita)";

const STEPS = [
  {
    title: "Choisis un jeu",
    text: "Prends une boîte dans la bibliothèque.",
    Drawing: DRAWINGS.Boxes,
    className:
      "bg-[#12a35a] shadow-[0_9px_0_#0b6b3a] col-[2/11] row-[2/6] ml-0 lg:col-[2/9] lg:row-[2/-1]",
  },
  {
    title: "Prends une place",
    text: "Une place libre, ou ta propre table.",
    Drawing: DRAWINGS.Seats,
    className:
      "bg-[#f6b71c] text-[#14102b] shadow-[0_9px_0_#b87c00] col-[3/12] row-[7/11] mr-0 lg:col-[10/16] lg:row-[1/-2] lg:mr-(--gap) lg:mt-0",
  },
  {
    title: "L’hôte t’accepte",
    text: "Il voit ton pseudo et dit oui.",
    Drawing: DRAWINGS.Approval,
    className:
      "bg-[#e23a2b] shadow-[0_9px_0_#9c2015] col-[2/11] row-[12/16] ml-0 lg:col-[17/23] lg:row-[2/-1] lg:ml-(--gap)",
  },
  {
    title: "Joue !",
    text: "Le serveur vérifie chaque coup.",
    Drawing: DRAWINGS.Dice,
    className:
      "bg-[#1f7fe0] max-lg:col-[1/-1] max-lg:row-[16] max-lg:m-0 max-lg:mt-(--gap) max-lg:rounded-none max-lg:px-[max(20px,calc(50%-var(--c)*5))] max-lg:pb-4 max-lg:pt-2.5 max-lg:[&_svg]:max-h-[calc(var(--c)*2.1)] lg:shadow-[0_9px_0_#12539a] lg:col-[24/30] lg:row-[1/-2] lg:mt-0 lg:mr-0",
  },
];

/** Three rows less on short windows, so the cards keep a readable width. */
const wide = (bottom: number) => ({
  corners: [
    [0, 0], [7, 0], [7, bottom], [14, bottom],
    [14, 0], [21, 0], [21, bottom], [27, bottom],
  ] as [number, number][],
  steps: [0, 0, 1, 1, 2, 2, 3],
  pawns: [
    { color: "yellow", at: [11, bottom] },
    { color: "red", at: [17, 0] },
    { color: "blue", at: [23, bottom] },
  ] as { color: "yellow" | "red" | "blue"; at: [number, number] }[],
});

const NARROW: ReturnType<typeof wide> = {
  corners: [[0, 0], [9, 0], [9, 5], [0, 5], [0, 10], [9, 10], [9, 14]],
  steps: [0, 0, 1, 1, 2, 2],
  pawns: [
    { color: "yellow", at: [6, 5] },
    { color: "red", at: [4, 10] },
    { color: "blue", at: [9, 11] },
  ],
};

const PATH =
  "absolute left-1/2 top-0 w-[calc(var(--c)*var(--cols))] -translate-x-1/2 overflow-visible";

export default function HowItWorksPage() {
  return (
    <ArcadeShell>
      <div
        // --c is the side of one cell: everything on the board follows it.
        className="flex flex-1 flex-col [--c:min((100vw-40px)/10,max(35px,(100svh-458px)/15),56px)] [--cols:10] [--gap:calc(var(--c)*0.27)] [--rows:15] lg:justify-center lg:[--c:max(34px,min((100vw-128px)/28,(100svh-350px)/var(--rows),50px))] lg:[--cols:28] lg:[--rows:13] lg:[@media(max-height:799px)]:[--rows:10]"
      >
        <header className="mx-auto w-full max-w-[1520px] px-5 pb-3 text-center lg:pb-4 lg:w-[calc(var(--c)*28)] lg:px-0 lg:text-left">
          <h1
            className={cn(
              LILITA,
              "text-[40px] leading-none md:text-[56px] lg:text-[min(66px,8.4svh)]",
            )}
          >
            Comment jouer
          </h1>
          <p className="mt-1 text-[#d9d0ff] md:text-xl">
            Quatre étapes, et la partie commence.
          </p>
        </header>

        <div className="relative flex grow flex-col lg:grow-0">
          <BoardPath {...NARROW} className={cn(PATH, "lg:hidden")} />
          <BoardPath
            {...wide(12)}
            className={cn(PATH, "max-lg:hidden [@media(max-height:799px)]:hidden")}
          />
          <BoardPath
            {...wide(9)}
            className={cn(PATH, "max-lg:hidden [@media(min-height:800px)]:hidden")}
          />

          <ol role="list" className="relative grid grow grid-cols-[1fr_repeat(var(--cols),var(--c))_1fr] grid-rows-[repeat(var(--rows),var(--c))] max-lg:auto-rows-auto">
            {STEPS.map(({ title, text, Drawing, className }, index) => (
              <li
                key={title}
                className={cn(
                  "m-(--gap) mb-[calc(var(--gap)+9px)] grid min-h-0 grid-cols-[1fr_38%] grid-rows-[auto_auto_auto] content-center gap-x-2 rounded-[calc(var(--c)*0.5)] px-[calc(var(--c)*0.4)]",
                  "lg:flex lg:flex-col lg:items-center lg:p-[calc(var(--c)*0.32)] lg:pb-[calc(var(--c)*0.4)] lg:text-center",
                  className,
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    LILITA,
                    "lg:-order-2 grid size-[calc(var(--c)*0.8)] shrink-0 place-items-center rounded-full bg-white text-[calc(var(--c)*0.52)] leading-none text-[#14102b] lg:size-[calc(var(--c)*1.1)] lg:text-[calc(var(--c)*0.7)]",
                  )}
                >
                  {index + 1}
                </span>
                <h2
                  className={cn(
                    LILITA,
                    "mt-1 whitespace-nowrap text-[calc(var(--c)*0.63)] leading-none lg:text-[calc(var(--c)*0.674)]",
                  )}
                >
                  {title}
                </h2>
                <p className="mt-1 text-balance text-[max(14px,calc(var(--c)*0.41))] font-medium leading-tight">
                  {text}
                </p>
                <div
                  aria-hidden
                  className="col-start-2 row-span-3 row-start-1 grid min-h-0 place-items-center lg:-order-1 lg:w-full lg:flex-1 [&>svg]:size-full"
                >
                  <Drawing />
                </div>
                {index === 3 && (
                  <Link
                    href="/games"
                    className={cn(
                      BUTTON,
                      BUTTON_YELLOW,
                      "col-span-2 mt-2.5 h-12 text-2xl lg:hidden",
                    )}
                  >
                    Choisir
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </div>

        <div className="mx-auto hidden w-[calc(var(--c)*28)] items-center justify-between gap-6 pb-5 pt-4 lg:flex">
          <p className="text-lg text-[#d9d0ff]">
            Avec un ami, ouvre ta table et envoie-lui le lien.
          </p>
          <Link
            href="/games"
            className={cn(BUTTON, BUTTON_YELLOW, "h-[52px] px-8 text-[26px]")}
          >
            Choisir un jeu
          </Link>
        </div>
      </div>
    </ArcadeShell>
  );
}
