"use client";

import dynamic from "next/dynamic";

import { GameLoading } from "@/components/game-frame/game-loading";

/**
 * Charge la partie locale SANS rendu serveur : elle relit une éventuelle
 * sauvegarde dans `localStorage` dès son premier rendu, ce qui différerait du
 * HTML serveur (erreur d'hydratation). Même schéma que `local-tetris.tsx`.
 */
const LocalCheckers = dynamic(
  () => import("@/games/checkers/local/local-checkers").then((module) => module.LocalCheckers),
  {
    ssr: false,
    loading: () => <GameLoading />,
  },
);

export function CheckersLocalClient() {
  return <LocalCheckers />;
}
