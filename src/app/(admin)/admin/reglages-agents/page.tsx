import type { Metadata } from "next";

import { AgentSettingsForm } from "@/components/admin/agent-settings-form";
import { PageHeader } from "@/components/admin/ui";
import { targetOf } from "@/lib/admin/audit";
import { formatDate } from "@/lib/admin/format";
import { requireAdminSession } from "@/lib/admin/session";
import { getAgentSettings } from "@/lib/agents/settings";
import { getWalletSettings } from "@/lib/wallet/settings";

export const metadata: Metadata = { title: "Réglages agents — Administration" };

export default async function AgentSettingsPage() {
  await requireAdminSession();
  const [{ updatedAt, updatedBy, ...settings }, prices] = await Promise.all([getAgentSettings(), getWalletSettings()]);
  const who = updatedBy && (await targetOf(updatedBy)).name;
  return (
    <>
      <PageHeader title="Réglages agents" subtitle="Rien n’ouvre tant qu’une case est vide. Un changement compte pour les nouvelles opérations." />
      <AgentSettingsForm
        initial={{
          open: settings.open,
          depositBps: settings.depositBps,
          withdrawalBps: settings.withdrawalBps,
          payday: settings.payday,
          dailyLimitMinor: settings.dailyLimitMinor,
          office: settings.office,
          conditions: settings.conditions,
        }}
        prices={{ currency: prices.currency, buyMinorPerPoint: prices.buyMinorPerPoint, sellMinorPerPoint: prices.sellMinorPerPoint }}
        lastChange={updatedAt && `${formatDate(updatedAt)}, par ${who}`}
      />
    </>
  );
}
