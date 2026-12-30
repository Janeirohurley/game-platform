import type { Metadata } from "next";

import { CheckersLocalClient } from "./checkers-local-client";
import { gamePreview } from "@/lib/previews/preview";

export const metadata: Metadata = {
  title: "Dames sur cet appareil",
  description:
    "Joue aux dames à deux sur le même écran, chacun son tour. Aucun serveur nécessaire.",
  ...gamePreview("checkers"),
};

export default function CheckersLocalPage() {
  return <CheckersLocalClient />;
}
