"use client";

import dynamic from "next/dynamic";

import { GameLoading } from "@/components/game-frame/game-loading";

/** Client only, like the other games on this device. */
const LocalIkibuguzo = dynamic(
  () =>
    import("@/games/ikibuguzo/local/local-ikibuguzo").then(
      (module) => module.LocalIkibuguzo,
    ),
  { ssr: false, loading: () => <GameLoading /> },
);

export function IkibuguzoLocalClient() {
  return <LocalIkibuguzo />;
}
