import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { agentSettings } from "@/lib/db/schema/agents";
import { getWalletSettings } from "@/lib/wallet/settings";

const ID = "default";

export interface AgentSettings {
  open: boolean;
  depositBps: number | null;
  withdrawalBps: number | null;
  payday: number | null;
  dailyLimitMinor: number | null;
  office: string;
  conditions: string;
}

export type OpenSettings = AgentSettings & {
  depositBps: number;
  withdrawalBps: number;
  payday: number;
  dailyLimitMinor: number;
};

/** Every choice of this page is made. The database asks for the same. */
export const isComplete = (settings: AgentSettings): settings is OpenSettings =>
  settings.depositBps !== null &&
  settings.withdrawalBps !== null &&
  settings.payday !== null &&
  settings.dailyLimitMinor !== null &&
  settings.office !== "" &&
  settings.conditions !== "";

/** No row means that nothing was chosen. */
export async function getAgentSettings(): Promise<AgentSettings & { updatedBy: string | null; updatedAt: Date | null }> {
  const [row] = await db.select().from(agentSettings).where(eq(agentSettings.id, ID));
  return (
    row ?? {
      open: false, depositBps: null, withdrawalBps: null, payday: null, dailyLimitMinor: null,
      office: "", conditions: "", updatedBy: null, updatedAt: null,
    }
  );
}

/** Settings and prices while the agents work; null while they are closed. */
export async function getOpenAgents() {
  const [settings, prices] = await Promise.all([getAgentSettings(), getWalletSettings()]);
  const { buyMinorPerPoint } = prices;
  if (!settings.open || !isComplete(settings) || !buyMinorPerPoint || prices.sellMinorPerPoint > buyMinorPerPoint) return null;
  return { settings, prices: { ...prices, buyMinorPerPoint } };
}

export async function saveAgentSettings(values: AgentSettings, updatedBy: string) {
  const row = { ...values, updatedBy, updatedAt: new Date() };
  await db.insert(agentSettings).values({ id: ID, ...row }).onConflictDoUpdate({ target: agentSettings.id, set: row });
}
