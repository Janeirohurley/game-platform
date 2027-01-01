import { cache } from "react";
import { connection } from "next/server";
import { eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { walletSettings } from "@/lib/db/schema/points";
import { GAME_IDS } from "@/lib/games/registry";
import { WalletError } from "@/lib/wallet/errors";
import { WALLET_SETTINGS_ID } from "@/lib/wallet/points-types";
import { getWalletSettings } from "@/lib/wallet/settings";
import { mailRule, MAILS } from "@/lib/mails/kinds";
import { TALK } from "@/lib/realtime/talk";

/**
 * What the administrators closed. One list holds everything: `game:ludo`,
 * `deposit:agent`, `chat` for the whole site, `chat:ludo` for one game and
 * `mail:ban` for a mail which does not leave (see lib/mails/kinds.ts).
 * What is not in it is open. The game server gets the list with each check
 * (see api/internal/paid-matches) and applies the games and the talk.
 */
export const RULES: readonly string[] = [
  ...["deposit", "withdrawal"].flatMap((what) => [`${what}:system`, `${what}:agent`]),
  ...GAME_IDS.map((id) => `game:${id}`),
  ...TALK.flatMap((what) => [what, ...GAME_IDS.map((id) => `${what}:${id}`)]),
  ...Object.keys(MAILS).map(mailRule),
];

export async function readClosedRules(): Promise<string[]> {
  const [row] = await db
    .select({ closed: walletSettings.closed })
    .from(walletSettings)
    .where(eq(walletSettings.id, WALLET_SETTINGS_ID));
  return row?.closed ?? [];
}

/** For the pages: read once per visit, never while the site is built. */
export const getClosedRules = cache(async (): Promise<string[]> => {
  await connection();
  try {
    return await readClosedRules();
  } catch (error) {
    // The home page and the games on this device work without the database.
    console.error("[site-rules]", error);
    return [];
  }
});

/** False: it was already so. Two administrators at once lose nothing. */
export async function setRule(rule: string, open: boolean): Promise<boolean> {
  if (!RULES.includes(rule)) throw new WalletError("validation", "Unknown rule.");
  await getWalletSettings();
  const { closed } = walletSettings;
  const changed = await db
    .update(walletSettings)
    .set({ closed: open ? sql`array_remove(${closed}, ${rule})` : sql`array_append(${closed}, ${rule})` })
    .where(sql`${eq(walletSettings.id, WALLET_SETTINGS_ID)} and (${rule} = any(${closed})) = ${open}`)
    .returning({ id: walletSettings.id });
  return changed.length > 0;
}

/** For the players' orders: those already sent go to their end. */
export async function refuseClosed(rule: "deposit:system" | "withdrawal:system") {
  if ((await readClosedRules()).includes(rule)) {
    throw new WalletError("invalid_state", "Closed for now.", { closed: true });
  }
}
