import type { Metadata } from "next";
import { headers } from "next/headers";

import { AgentPicture, AgentSecurity } from "@/components/agents/agent-account";
import { AgentCard, AgentFrame } from "@/components/agents/agent-frame";
import { GREY, Warning } from "@/components/agents/agent-shared";
import { CARD_TITLE, LINES } from "@/components/wallet/wallet-shared";
import { requireAgent } from "@/lib/agents/page";
import { auth } from "@/lib/auth";
import { ensureProfileForUser } from "@/lib/profile/queries";
import { cn } from "cn";

export const metadata: Metadata = { title: "Mon compte — Espace agent" };

export default async function AgentAccountPage() {
  const { agent, stopped } = await requireAgent();
  const session = await auth.api.getSession({ headers: await headers() });
  const { name, email, image } = session!.user;
  const { username } = await ensureProfileForUser(agent.userId, name);
  return (
    <AgentFrame title="Mon compte">
      {stopped && <Warning>{stopped}</Warning>}
      <AgentCard>
        <h2 className={CARD_TITLE}>{username}</h2>
        <AgentPicture image={image ?? null} />
        <dl className={cn(LINES, "mt-3")}>
          {[
            ["Code agent", agent.code],
            ["Nom complet", agent.fullName],
            ["Téléphone", agent.phone],
            ["Ville et quartier", agent.town],
            ["Où te trouver", agent.place],
            ["Adresse mail", email],
          ].map(([label, value]) => (
            <div key={label} className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 py-1.5">
              <dt className={cn(GREY, "text-[15px] lg:text-[17px]")}>{label}</dt>
              <dd className="text-base font-bold wrap-anywhere lg:text-[18px]">{value}</dd>
            </div>
          ))}
        </dl>
        <p className={cn(GREY, "mt-2 text-[14px] leading-5 lg:text-[16px]")}>Une erreur ou un changement ? Passe au bureau.</p>
      </AgentCard>
      <AgentSecurity gamerTag={username} />
    </AgentFrame>
  );
}
