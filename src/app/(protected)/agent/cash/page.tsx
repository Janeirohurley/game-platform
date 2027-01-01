import type { Metadata } from "next";

import { AgentCard, AgentFrame } from "@/components/agents/agent-frame";
import { CancelCash, CashForm } from "@/components/agents/agent-forms";
import { Dark, LABEL, Line, money, Warning } from "@/components/agents/agent-shared";
import { AutoRefresh } from "@/components/leaderboard/auto-refresh";
import { ClosedShop } from "@/components/wallet/closed-shop";
import { points } from "@/components/wallet/wallet-shared";
import { getAgentNumbers, getCashRequest } from "@/lib/agents/operations";
import { requireAgent } from "@/lib/agents/page";
import { getAgentSettings } from "@/lib/agents/settings";
import { cn } from "cn";

export const metadata: Metadata = { title: "Du cash — Espace agent" };

/** A suspended agent may still give the points back. */
export default async function AgentCashPage() {
  const { agent, open } = await requireAgent();
  const [{ balance }, request, { office }] = await Promise.all([getAgentNumbers(agent.userId), getCashRequest(agent.userId), getAgentSettings()]);
  return (
    <AgentFrame title="Du cash" back>
      <AutoRefresh seconds={5} />
      <AgentCard>
        {request ? (
          <>
            <Line label="Tu rends" tone="mauve">
              {points(request.points)}
            </Line>
            <Line label="Le bureau te donne" tone="yellow">
              {money(request.moneyMinor, request.currency)}
            </Line>
            <p className={cn(LABEL, "mt-4")}>Ton code pour le bureau</p>
            <Dark className="text-[46px] leading-[54px] tracking-[0.08em]">
              {request.secret?.slice(0, 3)} {request.secret?.slice(3)}
            </Dark>
            <Warning red>Donne ce code après avoir reçu et compté l’argent.</Warning>
            <p className="mt-3 text-[15px] leading-6 break-words whitespace-pre-line text-[#6b6380] lg:text-[17px]">{office}</p>
            <CancelCash id={request.id} />
          </>
        ) : open ? (
          <CashForm buyMinorPerPoint={open.prices.buyMinorPerPoint} currency={open.prices.currency} balance={balance} office={open.settings.office} />
        ) : (
          <ClosedShop title="Agents fermés">Tes points restent à toi.</ClosedShop>
        )}
      </AgentCard>
    </AgentFrame>
  );
}
