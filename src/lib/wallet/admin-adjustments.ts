/**
 * Administrator point adjustments — the ONLY path that moves a user's
 * points on their behalf. Every adjustment carries a MANDATORY reason,
 * is posted as a `wallet_transactions` row of type `adjustment`, and is
 * mirrored into `admin_audit_log` by the calling server action.
 *
 * The points come from the account of the site and go back to it. A sale
 * writes the money received in the same transaction.
 *
 * The engine enforces the invariants: integer amount, one currency,
 * wallet locked `FOR UPDATE`, and no overdraft on a debit.
 */

import { randomUUID } from "node:crypto";

import { db } from "@/lib/db";
import { recordCash } from "./cash";
import { postInternalMovementInTx } from "./engine";
import { refuseOwn, WalletError } from "./errors";
import { fromSitePosting, getBalanceMinor, invert } from "./ledger";
import { POINTS_CURRENCY } from "./points-types";
import { getWalletSettings } from "./settings";
import { ensureWallet } from "./wallet";

export type AdjustmentKind = "sale" | "gift" | "correction";

export interface AdjustPointsInput {
  targetUserId: string;
  /** Positive integer magnitude, in points. */
  amountMinor: number;
  direction: "credit" | "debit";
  /** Points are taken back only to put something right. */
  kind: AdjustmentKind;
  /** The money received, in the currency of the prices: for a sale, and only for it. */
  moneyMinor?: number;
  /** Mandatory, human-readable justification. */
  reason: string;
  adminId: string;
  /** Optional caller key; generated when absent. */
  idempotencyKey?: string;
}

export interface AdjustPointsResult {
  transactionId: string;
  walletId: string;
  balanceMinor: number;
  duplicate: boolean;
}

const isAmount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

export async function adjustUserPoints(
  input: AdjustPointsInput,
): Promise<AdjustPointsResult> {
  refuseOwn(input.adminId, input.targetUserId);
  const reason = input.reason.trim();
  if (!reason) {
    throw new WalletError("validation", "A reason is required.");
  }
  if (!isAmount(input.amountMinor)) {
    throw new WalletError("validation", "amountMinor must be a positive integer.");
  }
  if (input.direction !== "credit" && input.direction !== "debit") {
    throw new WalletError("validation", "direction must be credit or debit.");
  }
  if (input.direction === "debit" && input.kind !== "correction") {
    throw new WalletError("validation", "Points are taken back by a correction.");
  }
  if (input.kind === "sale" ? !isAmount(input.moneyMinor) : input.moneyMinor !== undefined) {
    throw new WalletError("validation", "A sale, and only a sale, has a price.");
  }

  const [wallet, { currency }] = await Promise.all([
    ensureWallet(input.targetUserId, POINTS_CURRENCY),
    getWalletSettings(),
  ]);
  const posting = fromSitePosting({ walletId: wallet.id, amountMinor: input.amountMinor });
  const idempotencyKey = `adjustment:${wallet.id}:${input.idempotencyKey ?? randomUUID()}`;

  const outcome = await db.transaction(async (tx) => {
    const moved = await postInternalMovementInTx(tx, {
      type: "adjustment",
      walletId: wallet.id,
      currency: POINTS_CURRENCY,
      posting: input.direction === "credit" ? posting : invert(posting),
      idempotencyKey,
      metadata: { reason, adminId: input.adminId, direction: input.direction, kind: input.kind },
      evenFrozen: true,
    });
    if (input.moneyMinor !== undefined && !moved.duplicate) {
      await recordCash(tx, {
        kind: "sale",
        amountMinor: input.moneyMinor,
        currency,
        reason,
        adminId: input.adminId,
        idempotencyKey,
        transactionId: moved.transaction.id,
      });
    }
    return moved;
  });

  return {
    transactionId: outcome.transaction.id,
    walletId: wallet.id,
    balanceMinor: await getBalanceMinor(wallet.id),
    duplicate: outcome.duplicate,
  };
}
