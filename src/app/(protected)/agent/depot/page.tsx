import type { Metadata } from "next";

import { AgentCard, AgentFrame } from "@/components/agents/agent-frame";
import { DepositForm } from "@/components/agents/agent-forms";
import { Warning } from "@/components/agents/agent-shared";
import { ClosedShop } from "@/components/wallet/closed-shop";
import { getAgentNumbers } from "@/lib/agents/operations";
import { requireAgent, termsOf } from "@/lib/agents/page";

export const metadata: Metadata = { title: "Dépôt — Espace agent" };

export default async function AgentDepositPage({ searchParams }: { searchParams: Promise<{ joueur?: string | string[] }> }) {
  const { agent, open, stopped } = await requireAgent("deposit");
  const { joueur } = await searchParams;
  const { balance } = await getAgentNumbers(agent.userId);
  return (
    <AgentFrame title="Dépôt" back>
      <AgentCard>
        {agent.status === "active" && stopped ? (
          <ClosedShop title="Dépôts fermés">Reviens un peu plus tard.</ClosedShop>
        ) : stopped || !open ? (
          <Warning>{stopped}</Warning>
        ) : (
          <DepositForm terms={termsOf(open)} balance={balance} initialPlayer={typeof joueur === "string" ? joueur.slice(0, 40) : ""} />
        )}
      </AgentCard>
    </AgentFrame>
  );
}
