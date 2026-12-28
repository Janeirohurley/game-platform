import type { Metadata } from "next";

import { LudoLocalClient } from "./ludo-local-client";

export const metadata: Metadata = {
  title: "Ludo sur cet appareil",
  description:
    "Joue au Ludo en local sur un seul écran, jusqu'à 4 joueurs sur le même appareil.",
};

export default function LudoLocalPage() {
  return <LudoLocalClient />;
}
