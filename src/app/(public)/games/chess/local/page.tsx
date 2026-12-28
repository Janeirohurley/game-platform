import type { Metadata } from "next";

import { ChessLocalClient } from "./chess-local-client";

export const metadata: Metadata = {
  title: "Échecs sur cet appareil",
  description:
    "Échecs 3D à deux sur le même écran ou contre Stockfish. Règles complètes, promotion et roque.",
};

export default function ChessLocalPage() {
  return <ChessLocalClient />;
}
