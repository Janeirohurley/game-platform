"use client";

import dynamic from "next/dynamic";

import { GameLoading } from "@/components/game-frame/game-loading";

/**
 * Charge la partie locale SANS rendu serveur : elle relit une éventuelle
 * sauvegarde dans `localStorage` dès son premier rendu, ce qui différerait du
 * HTML serveur (erreur d'hydratation). Le rendu 3D (three.js) n'a de toute
 * façon rien à faire côté serveur.
 */
const LudoPlay = dynamic(() => import("@/games/ludo/components/LudoPlay"), {
  ssr: false,
  loading: () => <GameLoading />,
});

export function LudoLocalClient() {
  return <LudoPlay />;
}
