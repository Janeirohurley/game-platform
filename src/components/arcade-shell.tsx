import type { ReactNode } from "react";
import { Figtree, Lilita_One } from "next/font/google";

import Navbar from "@/components/navbar";

const lilita = Lilita_One({
  variable: "--font-lilita",
  subsets: ["latin"],
  weight: "400",
});

const figtree = Figtree({ subsets: ["latin"] });

/** Purple background, fonts and header shared by the French pages. */
export default function ArcadeShell({
  children,
  header = <Navbar variant="home" />,
}: {
  children: ReactNode;
  header?: ReactNode;
}) {
  return (
    <main
      lang="fr"
      className={`${lilita.variable} ${figtree.className} flex min-h-svh flex-col overflow-x-clip bg-[#33207a] bg-[radial-gradient(#1f125026_1px,transparent_1.5px),radial-gradient(circle_at_55%_45%,#4a30a8,#33207a_50%,#1f1250)] bg-size-[6px_6px,auto] text-white`}
    >
      {header}
      {children}
    </main>
  );
}
