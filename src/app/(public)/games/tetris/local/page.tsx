import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { LocalTetris } from "@/games/tetris/local/local-tetris";
import { isGameLive } from "@/lib/games/registry";
import { gamePreview } from "@/lib/previews/preview";

export const metadata: Metadata = {
  title: "Tetris sur cet appareil",
  ...gamePreview("tetris"),
};

export default function TetrisLocalPage() {
  // Même garde que le reste du catalogue : un jeu « coming-soon » n'est pas jouable.
  if (!isGameLive("tetris")) redirect("/games");
  return <LocalTetris />;
}
