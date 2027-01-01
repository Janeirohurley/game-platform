import type { Metadata } from "next";

import { RallyLocalClient } from "./rally-local-client";
import { closedGamePage } from "@/components/closed-game";
import { gamePreview } from "@/lib/previews/preview";

export const metadata: Metadata = {
  title: "Rally sur cet appareil",
  description:
    "Tennis de table contre l'ordinateur : trois niveaux, coups puissants, premier à 11 points.",
  ...gamePreview("rally"),
};

export default async function RallyLocalPage() {
  return (await closedGamePage("rally")) ?? <RallyLocalClient />;
}
