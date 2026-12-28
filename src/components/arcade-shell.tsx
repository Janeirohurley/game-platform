import type { ReactNode } from "react";
import { ARCADE_FONTS } from "@/components/arcade-fonts";
import Navbar from "@/components/navbar";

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
      className={`${ARCADE_FONTS} flex min-h-svh flex-col overflow-x-clip bg-[#33207a] bg-[radial-gradient(#1f125026_1px,transparent_1.5px),radial-gradient(circle_at_55%_45%,#4a30a8,#33207a_50%,#1f1250)] bg-size-[6px_6px,auto] text-white`}
    >
      {header}
      {children}
    </main>
  );
}
