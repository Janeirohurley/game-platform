/**
 * An administrator stops what an account spends: it plays for free, pays
 * nothing and withdraws nothing. What a match owes it still arrives.
 */
import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { wallets } from "@/lib/db/schema/wallet";
import { WalletError } from "./errors";
import { POINTS_CURRENCY } from "./points-types";
import { ensureWallet } from "./wallet";

/** `reason` null: free again. */
export async function setFrozen(userId: string, reason: string | null): Promise<void> {
  const { id } = await ensureWallet(userId, POINTS_CURRENCY);
  await db.transaction(async (tx) => {
    await tx.select({ id: wallets.id }).from(wallets).where(eq(wallets.id, id)).for("update");
    const [account] = await tx
      .select({ excludedAt: user.excludedAt, deletedAt: user.deletedAt, isBot: user.isBot })
      .from(user)
      .where(eq(user.id, userId))
      .for("no key update");
    if (!account || account.deletedAt || account.isBot) throw new WalletError("not_found", "This account has no points.");
    if (account.excludedAt) throw new WalletError("forbidden", "The account is excluded.", { excluded: true });
    await tx
      .update(wallets)
      .set({ status: reason === null ? "active" : "frozen", frozenReason: reason })
      .where(eq(wallets.id, id));
  });
}

export async function isFrozen(userId: string, executor: Pick<typeof db, "$count"> = db): Promise<boolean> {
  return (await executor.$count(wallets, and(eq(wallets.userId, userId), eq(wallets.currency, POINTS_CURRENCY), eq(wallets.status, "frozen")))) > 0;
}
