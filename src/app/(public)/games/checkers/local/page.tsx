import type { Metadata } from "next";

import { CheckersLocalClient } from "./checkers-local-client";

export const metadata: Metadata = {
  title: "Dames sur cet appareil",
  description:
    "Joue aux dames à deux sur le même écran, chacun son tour. Aucun serveur nécessaire.",
};

export default function CheckersLocalPage() {
  return <CheckersLocalClient />;
}
