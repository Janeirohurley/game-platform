import type { ReactNode } from "react";
import Link from "next/link";
import { ARCADE_FONTS } from "@/components/arcade-fonts";
import { FOCUS } from "@/components/arcade-styles";
import { AgentBar, AgentHeader } from "@/components/agents/agent-nav";
import { BottomBar } from "@/components/bottom-bar";
import { InstallLink } from "@/components/install-app";
import Navbar from "@/components/navbar";
import { SeatBanner } from "@/components/seat-banner";

/** Purple background, fonts and header shared by the French pages. */
export default function ArcadeShell({
  children,
  header,
  agent,
}: {
  children: ReactNode;
  /** Its own header: neither the way back to a match nor the bar below. */
  header?: ReactNode;
  /** Read by an agent: the menus of their space instead of those of the players. */
  agent?: boolean;
}) {
  return (
    <main
      lang="fr"
      className={`${ARCADE_FONTS} flex min-h-svh flex-col overflow-x-clip pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] bg-[#33207a] bg-[radial-gradient(#1f125026_1px,transparent_1.5px),radial-gradient(circle_at_55%_45%,#4a30a8,#33207a_50%,#1f1250)] bg-size-[6px_6px,auto] text-white`}
    >
      {agent ? (
        <AgentHeader />
      ) : (header ?? (
        <>
          <SeatBanner />
          <Navbar variant="home" />
        </>
      ))}
      {children}
      <nav aria-label="Textes du site" className="relative z-10 flex shrink-0 flex-wrap justify-center gap-x-6 pb-1 text-[15px] text-[#d9d0ff]">
        {[...(agent ? [] : [["/devenir-agent", "Devenir agent"]]), ["/terms", "Conditions"], ["/privacy", "Confidentialité"]].map(([href, label]) => (
          <Link key={href} href={href} className={`flex min-h-11 items-center underline-offset-4 hover:text-white hover:underline ${FOCUS}`}>
            {label}
          </Link>
        ))}
        <InstallLink />
        <span className="flex min-h-11 items-center">Version {process.env.NEXT_PUBLIC_VERSION}</span>
      </nav>
      {agent ? <AgentBar /> : !header && <BottomBar />}
    </main>
  );
}
