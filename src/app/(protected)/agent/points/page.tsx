import type { Metadata } from "next";

import { AgentCard, AgentFrame } from "@/components/agents/agent-frame";
import { SupplyForm } from "@/components/agents/agent-forms";
import { GREY, money, Warning } from "@/components/agents/agent-shared";
import { AutoRefresh } from "@/components/leaderboard/auto-refresh";
import { CARD_TITLE, LINES, Pill, points } from "@/components/wallet/wallet-shared";
import { formatDate } from "@/lib/admin/format";
import { getAgentNumbers } from "@/lib/agents/operations";
import { requireAgent, termsOf } from "@/lib/agents/page";
import { listDepositsForUser } from "@/lib/wallet/deposit-requests";
import { cn } from "cn";

export const metadata: Metadata = { title: "Plus de points — Espace agent" };

const STATES = {
  pending: { label: "En attente", tone: "wait" },
  received: { label: "Reçus", tone: "good" },
  refused: { label: "Refusée", tone: "bad" },
  cancelled: { label: "Annulée", tone: "plain" },
} as const;

export default async function AgentSupplyPage() {
  const { agent, open, stopped } = await requireAgent();
  const [{ balance }, requests] = await Promise.all([getAgentNumbers(agent.userId), listDepositsForUser(agent.userId)]);
  return (
    <AgentFrame title="Plus de points" back>
      <AutoRefresh seconds={15} />
      <AgentCard>
        {stopped || !open ? (
          <Warning>{stopped}</Warning>
        ) : (
          <SupplyForm terms={termsOf(open)} balance={balance} instructions={open.prices.contactInstructions.trim()} office={open.settings.office} />
        )}
      </AgentCard>
      {requests.length > 0 && (
        <AgentCard>
          <h2 className={CARD_TITLE}>Mes demandes</h2>
          <ul className={cn(LINES, "mt-1")}>
            {requests.map((request) => (
              <li key={request.id} className="flex items-center justify-between gap-4 py-3">
                <p className="min-w-0">
                  <strong className="block text-base lg:text-[18px]">{points(request.amountMinor)}</strong>
                  <span className={cn(GREY, "block text-[14px] leading-5 break-words lg:text-[16px]")}>
                    {formatDate(request.createdAt)}, {money(request.moneyMinor, request.moneyCurrency)}, réf. {request.reference}
                  </span>
                  {request.adminNote && <span className="block text-[14px] font-semibold text-[#a51d12]">{request.adminNote}</span>}
                </p>
                <Pill tone={STATES[request.status].tone}>{STATES[request.status].label}</Pill>
              </li>
            ))}
          </ul>
        </AgentCard>
      )}
    </AgentFrame>
  );
}
