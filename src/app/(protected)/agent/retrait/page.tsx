import type { Metadata } from "next";

import { AgentCard, AgentFrame } from "@/components/agents/agent-frame";
import { WithdrawalForm } from "@/components/agents/agent-forms";
import { Warning } from "@/components/agents/agent-shared";
import { ClosedShop } from "@/components/wallet/closed-shop";
import { requireAgent, termsOf } from "@/lib/agents/page";

export const metadata: Metadata = { title: "Retrait — Espace agent" };

export default async function AgentWithdrawalPage() {
  const { agent, open, stopped } = await requireAgent("withdrawal");
  return (
    <AgentFrame title="Retrait" back>
      <AgentCard>
        {agent.status === "active" && stopped ? (
          <ClosedShop title="Retraits fermés">Reviens un peu plus tard.</ClosedShop>
        ) : stopped || !open ? (
          <Warning>{stopped}</Warning>
        ) : (
          <WithdrawalForm terms={termsOf(open)} code={agent.code} />
        )}
      </AgentCard>
    </AgentFrame>
  );
}
