import type { Metadata } from "next";

import { IkibuguzoLocalClient } from "./ikibuguzo-local-client";
import { closedGamePage } from "@/components/closed-game";
import { gamePreview } from "@/lib/previews/preview";

export const metadata: Metadata = {
  title: "Ikibuguzo sur cet appareil",
  description:
    "L’ikibuguzo contre l’ordinateur, ou à deux sur le même écran.",
  ...gamePreview("ikibuguzo"),
};

export default async function IkibuguzoLocalPage() {
  return (await closedGamePage("ikibuguzo")) ?? <IkibuguzoLocalClient />;
}
