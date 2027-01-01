import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { getClosedRules } from "@/lib/site-rules";
import { getAgent } from "./agents";
import { AGENT_CLOSED } from "./errors";
import { getOpenAgents } from "./settings";

/** For every page of the agent space: their line, or the way to become one. */
export async function requireAgent(kind?: "deposit" | "withdrawal") {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/sign-in?redirect=/agent");
  const agent = await getAgent(session.user.id);
  if (!agent?.code || (agent.status !== "active" && agent.status !== "suspended")) redirect("/devenir-agent");
  const [open, closed] = await Promise.all([getOpenAgents(), getClosedRules()]);
  return {
    agent: { ...agent, code: agent.code },
    open,
    closed,
    /** Why nothing can be done with a player now. */
    stopped:
      agent.status === "suspended"
        ? "Ton compte agent est arrêté par le système. Tu peux encore rendre tes points au bureau."
        : open
          ? kind && closed.includes(`${kind}:agent`)
            ? AGENT_CLOSED[kind]
            : null
          : "Les agents sont fermés pour le moment. Reviens un peu plus tard.",
  };
}

type Open = NonNullable<Awaited<ReturnType<typeof getOpenAgents>>>;

/** What the forms of an agent show and work out. */
export const termsOf = ({ prices, settings }: Open) => ({
  currency: prices.currency,
  buyMinorPerPoint: prices.buyMinorPerPoint,
  sellMinorPerPoint: prices.sellMinorPerPoint,
  minWithdrawalPoints: prices.minWithdrawalPoints,
  depositBps: settings.depositBps,
  withdrawalBps: settings.withdrawalBps,
});
