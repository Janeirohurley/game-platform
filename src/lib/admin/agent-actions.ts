"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { points, wide } from "@/components/wallet/wallet-shared";
import { decideAgent } from "@/lib/agents/agents";
import { AgentError } from "@/lib/agents/errors";
import { giveCash } from "@/lib/agents/operations";
import { DAYS, losesPoints } from "@/lib/agents/rules";
import { getAgentSettings, isComplete, saveAgentSettings, type AgentSettings } from "@/lib/agents/settings";
import { agentSettingsSchema, idSchema, secretSchema } from "@/lib/agents/validation";
import { rakeText } from "@/lib/games/paid";
import { formatMoney } from "@/lib/wallet/money";
import { getWalletSettings } from "@/lib/wallet/settings";
import { targetOf, writeAuditLog } from "./audit";
import { adminMessage } from "./messages";
import type { AdminActionResult } from "./points-actions";
import { requireAdminSession } from "./session";

const messageOf = (error: unknown) => (error instanceof AgentError ? error.message : adminMessage(error));

const DECISIONS = {
  accept: { status: "active", say: (name: string, code: string | null) => `${name} est agent. Son code : ${code}.` },
  refuse: { status: "refused", say: () => "Demande refusée. La personne peut lire la raison." },
  suspend: { status: "suspended", say: (name: string) => `${name} est suspendu.` },
  resume: { status: "active", say: (name: string) => `${name} est de nouveau en service.` },
} as const;

export async function decideAgentAction(id: string, decision: keyof typeof DECISIONS, why?: string): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const actor = { id: session.user.id, email: session.user.email };
  const known = Object.hasOwn(DECISIONS, decision) ? decision : "accept";
  const action = `agent.${known}`;
  try {
    const { status, say } = DECISIONS[z.enum(["accept", "refuse", "suspend", "resume"]).parse(decision)];
    const reason = decision === "refuse" ? z.string().trim().min(3).max(240).parse(why) : undefined;
    const agent = await decideAgent(idSchema.parse(id), status, session.user.id, reason);
    const target = await targetOf(agent.userId);
    await writeAuditLog({ action, status: "ok", actor, target, details: { code: agent.code, reason } });
    for (const path of ["/admin/agents", "/admin/audit"]) revalidatePath(path, "layout");
    return { ok: true, message: say(target.name, agent.code) };
  } catch (error) {
    const message = messageOf(error);
    await writeAuditLog({ action, status: "error", actor, errorMessage: message });
    return { ok: false, message };
  }
}

export async function giveCashAction(input: { agentId: string; id: string; secret: string }): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = { action: "agent.cash", actor: { id: session.user.id, email: session.user.email } };
  try {
    const agentId = idSchema.parse(input.agentId);
    const done = await giveCash({ agentId, id: idSchema.parse(input.id), secret: secretSchema.parse(input.secret), adminId: session.user.id });
    if (!done) throw new AgentError("Ce code n’est pas le bon. Demande-le encore à l’agent.");
    const target = await targetOf(agentId);
    await writeAuditLog({ ...audit, status: "ok", target, details: { points: done.points, moneyMinor: done.moneyMinor, currency: done.currency } });
    for (const path of ["/admin/agents", "/admin/caisse", "/admin/audit"]) revalidatePath(path, "layout");
    return { ok: true, message: `C’est noté : ${points(done.points)} rendus par ${target.name}.` };
  } catch (error) {
    const message = messageOf(error);
    await writeAuditLog({ ...audit, status: "error", errorMessage: message });
    return { ok: false, message };
  }
}

/** Every rule in words, as the journal says it. Null: not chosen. */
const rules = (currency: string): [what: string, say: (settings: AgentSettings) => string | null][] => {
  const part = (bps: number | null) => (bps === null ? null : `${rakeText(bps)} %`);
  return [
    ["la commission sur un dépôt", ({ depositBps }) => part(depositBps)],
    ["la commission sur un retrait", ({ withdrawalBps }) => part(withdrawalBps)],
    ["le jour de paiement des agents", ({ payday }) => (payday === null ? null : DAYS[payday - 1])],
    ["la limite par agent et par jour", ({ dailyLimitMinor: limit }) => (limit === null ? null : wide(formatMoney(limit, currency)))],
    ["l’adresse du bureau", ({ office }) => office.slice(0, 80) || null],
    ["l’ouverture des agents", ({ open }) => (open ? "ouvert" : "fermé")],
  ];
};

export async function saveAgentSettingsAction(input: unknown): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = { action: "agent.settings", actor: { id: session.user.id, email: session.user.email } };
  try {
    const values = agentSettingsSchema.parse(input);
    const [before, prices] = await Promise.all([getAgentSettings(), getWalletSettings()]);
    if (values.open && !isComplete(values)) throw new AgentError("Remplis toutes les cases avant d’ouvrir.");
    if (values.open && !prices.buyMinorPerPoint) throw new AgentError("Choisis d’abord le prix d’achat dans Tarifs.");
    if (values.open && prices.sellMinorPerPoint > prices.buyMinorPerPoint!) {
      throw new AgentError("Le prix de retrait est plus grand que le prix d’achat. Change-le d’abord dans Tarifs.");
    }
    if (values.open && losesPoints(values, prices)) {
      throw new AgentError("Tes deux commissions donnent plus que ce que le site garde. Baisse-les, ou change d’abord les prix dans Tarifs.");
    }
    await saveAgentSettings(values, session.user.id);
    for (const [what, say] of rules(prices.currency)) {
      const [old, now] = [say(before), say(values)];
      if (old !== now) await writeAuditLog({ ...audit, status: "ok", details: { what, before: old, after: now ?? "rien" } });
    }
    if (before.conditions !== values.conditions) {
      await writeAuditLog({ ...audit, status: "ok", details: { what: "les conditions des agents", before: null, after: "nouveau texte" } });
    }
    for (const path of ["/admin/reglages-agents", "/admin/audit", "/devenir-agent", "/wallet"]) revalidatePath(path);
    return { ok: true, message: `Enregistré. Les agents sont ${values.open ? "ouverts" : "fermés"}.` };
  } catch (error) {
    const message = messageOf(error);
    await writeAuditLog({ ...audit, status: "error", errorMessage: message });
    return { ok: false, message };
  }
}
