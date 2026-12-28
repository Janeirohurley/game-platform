import type { Metadata } from "next";

import { RallyLocalClient } from "./rally-local-client";

export const metadata: Metadata = {
  title: "Rally sur cet appareil",
  description:
    "Tennis de table contre l'ordinateur : trois niveaux, coups puissants, premier à 11 points.",
};

export default function RallyLocalPage() {
  return <RallyLocalClient />;
}
