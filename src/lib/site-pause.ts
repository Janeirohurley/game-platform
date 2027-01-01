import { eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { walletSettings } from "@/lib/db/schema/points";
import { PAUSE, pauseIn, readClosedRules } from "@/lib/site-rules";
import { WalletError } from "@/lib/wallet/errors";
import { WALLET_SETTINGS_ID } from "@/lib/wallet/points-types";
import { getWalletSettings } from "@/lib/wallet/settings";

const MAX_MS = 366 * 24 * 60 * 60 * 1000;

export const readPause = async () => pauseIn(await readClosedRules());

/** Null: the site opens again. */
export async function setPause(until: Date | null): Promise<void> {
  const left = until && until.getTime() - Date.now();
  // Also refuses a date which is not one.
  if (left !== null && !(left > 0 && left <= MAX_MS)) throw new WalletError("validation", "Not a date to come.");
  await getWalletSettings();
  const { closed } = walletSettings;
  const others = sql`array(select rule from unnest(${closed}) as rule where rule not like ${`${PAUSE}%`})`;
  await db
    .update(walletSettings)
    .set({ closed: until ? sql`array_append(${others}, ${PAUSE + until.toISOString()})` : others })
    .where(eq(walletSettings.id, WALLET_SETTINGS_ID));
}

/** For each page asked (see proxy.ts): the base is read every five seconds at most. */
const KEEP_MS = 5_000;
let known: { at: number; closed: Promise<string[]> } | null = null;
export async function currentPause(): Promise<Date | null> {
  if (!known || Date.now() - known.at > KEEP_MS) {
    // Without the database, the site stays open.
    known = { at: Date.now(), closed: readClosedRules().catch(() => []) };
  }
  return pauseIn(await known.closed);
}
