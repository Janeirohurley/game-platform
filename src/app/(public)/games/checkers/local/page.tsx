import type { Metadata } from "next";

import { CheckersLocalClient } from "./checkers-local-client";
import { closedGamePage } from "@/components/closed-game";
import { gamePreview } from "@/lib/previews/preview";

export const metadata: Metadata = {
  title: "Dames sur cet appareil",
  description:
    "Joue aux dames contre l’ordinateur, ou à deux sur le même écran. Aucun serveur nécessaire.",
  ...gamePreview("checkers"),
};

export default async function CheckersLocalPage() {
  return (await closedGamePage("checkers")) ?? <CheckersLocalClient />;
}
