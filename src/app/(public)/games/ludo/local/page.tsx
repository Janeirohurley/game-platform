import type { Metadata } from "next";

import { LudoLocalClient } from "./ludo-local-client";
import { gamePreview } from "@/lib/previews/preview";

export const metadata: Metadata = {
  title: "Ludo sur cet appareil",
  description:
    "Joue au Ludo en local sur un seul écran, jusqu'à 4 joueurs sur le même appareil.",
  ...gamePreview("ludo"),
};

export default function LudoLocalPage() {
  return <LudoLocalClient />;
}
