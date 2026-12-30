import type { Metadata } from "next";

import ArcadeShell from "@/components/arcade-shell";
import { getPartyViewer } from "@/lib/parties/viewer";
import { PartiesBrowser } from "./parties-browser";

export const metadata: Metadata = {
  title: "Parties",
  description:
    "Toutes les parties en direct de Game Arena, dans tous les jeux : à rejoindre ou à regarder.",
};

export default async function PartiesPage() {
  const viewer = await getPartyViewer();
  return (
    <ArcadeShell>
      <PartiesBrowser viewer={viewer} />
    </ArcadeShell>
  );
}
