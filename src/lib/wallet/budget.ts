import { and, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { ledgerEntries } from "@/lib/db/schema/wallet";
import { postInternalMovement } from "./engine";
import { WalletError } from "./errors";
import { rechargePosting, SITE_ACCOUNT, toAmount } from "./ledger";
import { MAX_POINTS_AMOUNT, POINTS_CURRENCY } from "./points-types";

/** What the site can still sell or give. */
export async function getBudget(): Promise<number> {
  const [row] = await db
    .select({ total: sql<string>`coalesce(sum(${ledgerEntries.amountMinor}), 0)::bigint` })
    .from(ledgerEntries)
    .where(and(eq(ledgerEntries.account, SITE_ACCOUNT), eq(ledgerEntries.currency, POINTS_CURRENCY)));
  return toAmount(row.total);
}

/** The only place where points are made, or taken away for good. */
export async function rechargeBudget(input: {
  amountMinor: number;
  direction: "add" | "remove";
  reason: string;
  adminId: string;
  idempotencyKey: string;
}) {
  const reason = input.reason.trim();
  if (!reason) throw new WalletError("validation", "A reason is required.");
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0 || input.amountMinor > MAX_POINTS_AMOUNT) {
    throw new WalletError("validation", "amountMinor must be a positive integer.");
  }
  const outcome = await postInternalMovement({
    type: "recharge",
    walletId: null,
    currency: POINTS_CURRENCY,
    posting: rechargePosting(input.direction === "add" ? input.amountMinor : -input.amountMinor),
    idempotencyKey: `recharge:${input.idempotencyKey}`,
    metadata: { reason, adminId: input.adminId, direction: input.direction === "add" ? "credit" : "debit" },
  });
  return { transactionId: outcome.transaction.id, duplicate: outcome.duplicate, balanceMinor: await getBudget() };
}
