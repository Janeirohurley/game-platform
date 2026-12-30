import type { PaidRules } from "@/lib/games/paid";
import { getWalletSettings } from "./settings";

/** What the screens may show of the paid matches: nothing while closed. */
export async function getPaidRules(): Promise<PaidRules | null> {
  const settings = await getWalletSettings();
  if (!settings.paidOpen || settings.paidRakeBps === null) return null;
  return {
    min: settings.minStakePoints,
    max: settings.maxStakePoints,
    quick: settings.paidQuickPrices ?? [],
    rakeBps: settings.paidRakeBps,
    buy:
      settings.buyMinorPerPoint === null
        ? null
        : { minorPerPoint: settings.buyMinorPerPoint, currency: settings.currency },
  };
}
