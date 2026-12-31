import type { Metadata } from "next";

import { ChessLocalClient } from "./chess-local-client";
import { closedGamePage } from "@/components/closed-game";
import { gamePreview } from "@/lib/previews/preview";

export const metadata: Metadata = {
  title: "Échecs sur cet appareil",
  description:
    "Échecs 3D à deux sur le même écran ou contre Stockfish. Règles complètes, promotion et roque.",
  ...gamePreview("chess"),
};

export default async function ChessLocalPage() {
  return (await closedGamePage("chess")) ?? <ChessLocalClient />;
}
