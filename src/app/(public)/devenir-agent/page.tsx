import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AgentCard, AgentFrame } from "@/components/agents/agent-frame";
import { ApplyForm } from "@/components/agents/agent-forms";
import { GREY, Line, Warning, YELLOW } from "@/components/agents/agent-shared";
import { CARD_TITLE } from "@/components/wallet/wallet-shared";
import { agentObstacle, getAgent } from "@/lib/agents/agents";
import { DAYS } from "@/lib/agents/rules";
import { getOpenAgents } from "@/lib/agents/settings";
import { auth } from "@/lib/auth";
import { rakeText } from "@/lib/games/paid";
import { LEGAL } from "@/lib/legal";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Devenir agent",
  description: "Vends et rachète des points près de chez toi, en face des joueurs.",
};

const STEPS = ["Tu achètes des points à Game Arena.", "Tu les vends aux joueurs au prix du site.", "Tu paies leurs retraits, et les points te reviennent."];
const TEXT = "text-[15px] leading-6 lg:text-[17px]";

export default async function BecomeAgentPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  const [open, agent] = await Promise.all([getOpenAgents(), session && getAgent(session.user.id)]);
  if (agent?.status === "active" || agent?.status === "suspended") redirect("/agent");
  const obstacle = session && open && agent?.status !== "pending" ? await agentObstacle(session.user.id) : null;

  return (
    <AgentFrame visitor title="Deviens agent" text="Vends et rachète des points près de chez toi. Tu gagnes à chaque opération.">
      {agent?.status === "pending" && (
        <AgentCard>
          <h2 className={CARD_TITLE}>Demande envoyée</h2>
          <p className={cn(GREY, TEXT, "mt-3")}>Le système lit ta demande. Reviens sur cette page pour voir la réponse. En attendant, ne joue pas avec ce compte.</p>
        </AgentCard>
      )}
      {!open ? (
        agent?.status !== "pending" && (
          <AgentCard>
            <h2 className={CARD_TITLE}>Bientôt</h2>
            <p className={cn(GREY, TEXT, "mt-3")}>Les demandes ne sont pas encore ouvertes. Reviens un peu plus tard.</p>
          </AgentCard>
        )
      ) : (
        <AgentCard>
          <h2 className={CARD_TITLE}>Ce que tu gagnes</h2>
          <Line label="Sur un dépôt" tone="mauve">
            {rakeText(open.settings.depositBps)} %
          </Line>
          <Line label="Sur un retrait" tone="mauve">
            {rakeText(open.settings.withdrawalBps)} %
          </Line>
          <p className={cn(GREY, TEXT, "mt-3")}>
            Commissions payées chaque {DAYS[open.settings.payday - 1]}. Elles peuvent changer pour les prochaines opérations.
          </p>
        </AgentCard>
      )}
      <AgentCard>
        <h2 className={CARD_TITLE}>Comment ça marche</h2>
        <ol className="mt-3 grid gap-3">
          {STEPS.map((step, index) => (
            <li key={step} className={cn(TEXT, "flex items-center gap-3")}>
              <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-[#ffd54a] font-bold">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
        <p className={cn(TEXT, "mt-4 font-semibold")}>Un agent travaille toujours en face du joueur, jamais à distance.</p>
      </AgentCard>
      {agent?.status !== "pending" && (
        <AgentCard>
          <h2 className={CARD_TITLE}>Il te faut</h2>
          <ul className={cn(TEXT, "mt-3 list-disc pl-5")}>
            <li>Un compte neuf, créé sans parrain</li>
            <li>N’avoir jamais joué avec ce compte</li>
            <li>Une adresse mail confirmée</li>
            <li>Avoir {LEGAL.paidAge} ans ou plus</li>
          </ul>
          {open &&
            (!session ? (
              <Link href="/sign-in?redirect=/devenir-agent" className={YELLOW}>
                Faire ma demande
              </Link>
            ) : (
              obstacle && <Warning red>{obstacle}</Warning>
            ))}
        </AgentCard>
      )}
      {agent?.status === "refused" && agent.adminNote && (
        <Warning red>Ta demande a été refusée : {agent.adminNote}</Warning>
      )}
      {open && session && agent?.status !== "pending" && !obstacle && (
        <AgentCard>
          <h2 className={CARD_TITLE}>Ma demande</h2>
          <ApplyForm conditions={open.settings.conditions} age={LEGAL.paidAge} />
        </AgentCard>
      )}
    </AgentFrame>
  );
}
