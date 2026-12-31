/**
 * Withdrawal requests — the MANUAL payout queue.
 *
 * Money rules:
 *  - creating a request DEBITS the wallet immediately (the user's balance
 *    always reflects spendable points); the debit is a normal ledger
 *    movement (`type: "withdrawal"`): the points wait in `hold:withdrawals`;
 *  - a rejection posts the exact INVERSE movement (`type: "refund"`);
 *  - approving only advances the request status, and reserves the request to
 *    this administrator: nobody else pays it a second time, nor gives the
 *    points back after the money went out;
 *  - marking paid brings the points back to the account of the site and
 *    writes the money that went out — the payment itself happens outside.
 *
 * Everything is idempotent and serialized: the request row is locked
 * `FOR UPDATE` on every decision, and the underlying movement carries its
 * own idempotency key.
 */

import { randomUUID } from "node:crypto";
import { desc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  ledgerEntries,
  wallets,
} from "@/lib/db/schema/wallet";
import { withdrawalRequests } from "@/lib/db/schema/points";
import { user } from "@/lib/db/schema/auth";
import { profiles } from "@/lib/db/schema/profiles";
import { recordCash } from "./cash";
import { invert, toAmount, withdrawalPaidPosting, withdrawalPosting } from "./ledger";
import { postInternalMovementInTx, type DbTx } from "./engine";
import { assertGiftKept } from "./gifts";
import { estimateWithdrawalMinor, getWalletSettings } from "./settings";
import { ensureWallet } from "./wallet";
import { refuseOwn, WalletError } from "./errors";
import { isFrozen } from "./freeze";
import { POINTS_CURRENCY } from "./points-types";

export type WithdrawalRequestRow = typeof withdrawalRequests.$inferSelect;

export interface CreateWithdrawalRequestInput {
  userId: string;
  /** Points to withdraw — integer, at least the configured minimum. */
  points: number;
  userNote?: string | null;
  /** Client-supplied key; namespaced per user before being stored. */
  idempotencyKey: string;
}

export interface CreateWithdrawalRequestResult {
  request: WithdrawalRequestRow;
  balanceMinor: number;
  duplicate: boolean;
}

async function balanceInTx(tx: DbTx, walletId: string): Promise<number> {
  const rows = await tx
    .select({
      total: sql<string | null>`coalesce(sum(${ledgerEntries.amountMinor}), 0)::bigint`,
    })
    .from(ledgerEntries)
    .where(eq(ledgerEntries.walletId, walletId));
  return toAmount(rows[0]?.total ?? 0);
}

function assertPoints(points: unknown): number {
  if (
    typeof points !== "number" ||
    !Number.isSafeInteger(points) ||
    points <= 0
  ) {
    throw new WalletError("validation", "points must be a positive integer.");
  }
  return points;
}

/**
 * Create a withdrawal request. The debit and the request row commit
 * together, so the queue can never show a request whose points were not
 * actually taken (nor take points without a request).
 */
export async function createWithdrawalRequest(
  input: CreateWithdrawalRequestInput,
): Promise<CreateWithdrawalRequestResult> {
  const points = assertPoints(input.points);
  if (!input.idempotencyKey.trim()) {
    throw new WalletError("validation", "idempotencyKey is required.");
  }

  const settings = await getWalletSettings();
  if (points < settings.minWithdrawalPoints) {
    throw new WalletError(
      "validation",
      `The minimum withdrawal is ${settings.minWithdrawalPoints} points.`,
      { minWithdrawalPoints: settings.minWithdrawalPoints },
    );
  }

  const payoutMinor = estimateWithdrawalMinor(settings, points);

  const wallet = await ensureWallet(input.userId, POINTS_CURRENCY);
  const storedKey = `withdrawal-request:${input.userId}:${input.idempotencyKey.trim()}`;

  return db.transaction(async (tx) => {
    const own = await tx
      .select()
      .from(wallets)
      .where(eq(wallets.id, wallet.id))
      .limit(1)
      .for("update");
    if (!own[0]) {
      throw new WalletError("not_found", "Wallet not found.");
    }

    const existing = await tx
      .select()
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.idempotencyKey, storedKey))
      .limit(1);
    if (existing[0]) {
      return {
        request: existing[0],
        balanceMinor: await balanceInTx(tx, wallet.id),
        duplicate: true,
      };
    }

    const requestId = randomUUID();
    const inserted = await tx
      .insert(withdrawalRequests)
      .values({
        id: requestId,
        userId: input.userId,
        walletId: wallet.id,
        amountMinor: points,
        currency: POINTS_CURRENCY,
        payoutMinor,
        payoutCurrency: settings.currency,
        status: "pending",
        idempotencyKey: storedKey,
        userNote: input.userNote?.trim() || null,
      })
      .onConflictDoNothing({ target: withdrawalRequests.idempotencyKey })
      .returning();

    if (!inserted[0]) {
      // A concurrent retry won the insert — return its row, post nothing.
      const raced = await tx
        .select()
        .from(withdrawalRequests)
        .where(eq(withdrawalRequests.idempotencyKey, storedKey))
        .limit(1);
      if (!raced[0]) {
        throw new WalletError("internal", "Unable to create the request.");
      }
      return {
        request: raced[0],
        balanceMinor: await balanceInTx(tx, wallet.id),
        duplicate: true,
      };
    }

    // Debit under the same transaction. If the balance is insufficient the
    // whole transaction rolls back — no request, no debit.
    const movement = await postInternalMovementInTx(tx, {
      type: "withdrawal",
      walletId: wallet.id,
      currency: POINTS_CURRENCY,
      posting: withdrawalPosting({ walletId: wallet.id, amountMinor: points }),
      idempotencyKey: `withdrawal:${requestId}`,
      metadata: {
        withdrawalRequestId: requestId,
        reason: "withdrawal_request",
      },
    });
    await assertGiftKept(tx, wallet.id, movement.transaction.id);

    const updated = await tx
      .update(withdrawalRequests)
      .set({ debitTransactionId: movement.transaction.id })
      .where(eq(withdrawalRequests.id, requestId))
      .returning();

    return {
      request: updated[0] ?? inserted[0],
      balanceMinor: await balanceInTx(tx, wallet.id),
      duplicate: false,
    };
  });
}

async function lockRequest(
  tx: DbTx,
  requestId: string,
): Promise<WithdrawalRequestRow> {
  const rows = await tx
    .select()
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.id, requestId))
    .limit(1)
    .for("update");
  if (!rows[0]) {
    throw new WalletError("not_found", "Withdrawal request not found.");
  }
  return rows[0];
}

export interface AdminDecisionInput {
  requestId: string;
  adminId: string;
}

/** An approved request belongs to who approved it, as long as they are an administrator. */
async function refuseTaken(tx: DbTx, request: WithdrawalRequestRow, adminId: string): Promise<void> {
  if (request.status !== "approved" || !request.decidedBy || request.decidedBy === adminId) return;
  const [taker] = await tx.select({ name: user.name, role: user.role, banned: user.banned }).from(user).where(eq(user.id, request.decidedBy));
  if (taker?.role?.split(",").includes("admin") && !taker.banned) {
    throw new WalletError("forbidden", "Another administrator approved this request.", { takenBy: taker.name });
  }
}

/** pending → approved. No money movement: the points were debited at creation. */
export async function approveWithdrawalRequest(
  input: AdminDecisionInput,
): Promise<WithdrawalRequestRow> {
  return db.transaction(async (tx) => {
    const request = await lockRequest(tx, input.requestId);
    if (request.status === "approved" || request.status === "paid") {
      return request;
    }
    if (request.status !== "pending") {
      throw new WalletError(
        "invalid_state",
        `This request is ${request.status} and cannot be approved.`,
      );
    }
    refuseOwn(input.adminId, request.userId);
    const updated = await tx
      .update(withdrawalRequests)
      .set({
        status: "approved",
        decidedBy: input.adminId,
        decidedAt: new Date(),
      })
      .where(eq(withdrawalRequests.id, request.id))
      .returning();
    return updated[0];
  });
}

/** approved → paid (the admin paid outside the app). Idempotent. */
export async function markWithdrawalRequestPaid(
  input: AdminDecisionInput & {
    /** The administrator read that the points of this player are frozen. */
    seenFrozen?: boolean;
  },
): Promise<WithdrawalRequestRow> {
  const settings = await getWalletSettings();
  return db.transaction(async (tx) => {
    const request = await lockRequest(tx, input.requestId);
    if (request.status === "paid") return request;
    if (request.status !== "approved") {
      throw new WalletError(
        "invalid_state",
        "Only an approved request can be marked as paid.",
      );
    }
    refuseOwn(input.adminId, request.userId);
    await refuseTaken(tx, request, input.adminId);
    if (!input.seenFrozen && (await isFrozen(request.userId, tx))) {
      throw new WalletError("invalid_state", "The points of this player are frozen.", { unseen: true });
    }
    const movement = await postInternalMovementInTx(tx, {
      type: "withdrawal_paid",
      walletId: null,
      currency: request.currency,
      posting: withdrawalPaidPosting(request.amountMinor),
      idempotencyKey: `withdrawal-paid:${request.id}`,
      metadata: { withdrawalRequestId: request.id, userId: request.userId, adminId: input.adminId },
    });
    // The oldest requests had no fixed amount: it is fixed now, once paid.
    const payoutMinor = request.payoutMinor ?? estimateWithdrawalMinor(settings, request.amountMinor);
    const payoutCurrency = request.payoutCurrency ?? settings.currency;
    await recordCash(tx, {
      kind: "withdrawal",
      amountMinor: -payoutMinor,
      currency: payoutCurrency,
      reason: "Retrait payé",
      adminId: input.adminId,
      idempotencyKey: `withdrawal-paid:${request.id}`,
      transactionId: movement.transaction.id,
      withdrawalRequestId: request.id,
    });
    const updated = await tx
      .update(withdrawalRequests)
      .set({ status: "paid", paidAt: new Date(), payoutMinor, payoutCurrency })
      .where(eq(withdrawalRequests.id, request.id))
      .returning();
    return updated[0];
  });
}

export interface RejectWithdrawalInput extends AdminDecisionInput {
  /** Mandatory: why the request was refused (shown to the user). */
  reason: string;
}

/**
 * pending|approved → rejected, refunding the debited points with an
 * inverse movement. The reason is mandatory.
 */
export async function rejectWithdrawalRequest(
  input: RejectWithdrawalInput,
): Promise<{ request: WithdrawalRequestRow; duplicate: boolean }> {
  const reason = input.reason.trim();
  if (!reason) {
    throw new WalletError("validation", "A rejection reason is required.");
  }

  return db.transaction(async (tx) => {
    const request = await lockRequest(tx, input.requestId);
    if (request.status === "rejected") {
      return { request, duplicate: true };
    }
    if (request.status === "paid") {
      throw new WalletError(
        "invalid_state",
        "A paid request cannot be rejected.",
      );
    }
    await refuseTaken(tx, request, input.adminId);

    const movement = await postInternalMovementInTx(tx, {
      type: "refund",
      walletId: request.walletId,
      currency: request.currency,
      posting: invert(
        withdrawalPosting({ walletId: request.walletId, amountMinor: request.amountMinor }),
      ),
      idempotencyKey: `withdrawal-refund:${request.id}`,
      metadata: {
        withdrawalRequestId: request.id,
        reason: "withdrawal_rejected",
      },
    });

    const updated = await tx
      .update(withdrawalRequests)
      .set({
        status: "rejected",
        adminNote: reason,
        decidedBy: input.adminId,
        decidedAt: new Date(),
        refundTransactionId: movement.transaction.id,
      })
      .where(eq(withdrawalRequests.id, request.id))
      .returning();

    return { request: updated[0], duplicate: false };
  });
}

/** The user's own request history, newest first. */
export async function listWithdrawalRequestsForUser(
  userId: string,
  limit = 50,
): Promise<WithdrawalRequestRow[]> {
  return db
    .select()
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.userId, userId))
    .orderBy(desc(withdrawalRequests.createdAt))
    .limit(Math.min(Math.max(limit, 1), 200));
}

/** What an administrator still has to answer, or to pay. */
const TO_HANDLE = ["pending", "approved"];
export const WITHDRAWAL_FILTERS = {
  handle: TO_HANDLE,
  pending: ["pending"],
  approved: ["approved"],
  paid: ["paid"],
  rejected: ["rejected"],
};
export type WithdrawalFilter = "all" | keyof typeof WITHDRAWAL_FILTERS;

/**
 * One page of the queue. First what waits for an answer or a payment, the
 * oldest first; then the others, the newest first.
 */
export async function listWithdrawalRequestsAdmin(options: {
  filter: WithdrawalFilter;
  page: number;
  pageSize: number;
}) {
  const waiting = inArray(withdrawalRequests.status, TO_HANDLE);
  return db
    .select({
      request: withdrawalRequests,
      userName: user.name,
      userImage: user.image,
      gamerTag: profiles.username,
      frozen: sql<boolean>`${wallets.status} = 'frozen'`,
    })
    .from(withdrawalRequests)
    .innerJoin(user, eq(user.id, withdrawalRequests.userId))
    .innerJoin(wallets, eq(wallets.id, withdrawalRequests.walletId))
    .leftJoin(profiles, eq(profiles.userId, withdrawalRequests.userId))
    .where(
      options.filter === "all"
        ? undefined
        : inArray(withdrawalRequests.status, WITHDRAWAL_FILTERS[options.filter]),
    )
    .orderBy(
      sql`case when ${waiting} then 0 else 1 end`,
      sql`case when ${waiting} then ${withdrawalRequests.createdAt} end`,
      desc(withdrawalRequests.createdAt),
    )
    .limit(options.pageSize)
    .offset((options.page - 1) * options.pageSize);
}

/** For each status: how many requests, their points, and what is fixed or not to pay. */
export async function sumWithdrawals() {
  return db
    .select({
      status: withdrawalRequests.status,
      payoutCurrency: withdrawalRequests.payoutCurrency,
      count: sql<number>`count(*)::int`,
      amountMinor: sql<number>`sum(${withdrawalRequests.amountMinor})::float8`,
      /** Null for the requests older than the fixed amounts. */
      payoutMinor: sql<number | null>`sum(${withdrawalRequests.payoutMinor})::float8`,
      oldest: sql<Date>`min(${withdrawalRequests.createdAt})`.mapWith(withdrawalRequests.createdAt),
    })
    .from(withdrawalRequests)
    .groupBy(withdrawalRequests.status, withdrawalRequests.payoutCurrency);
}

/** How many requests an administrator still has to answer or to pay. */
export async function countWithdrawalsToHandle(): Promise<number> {
  return db.$count(withdrawalRequests, inArray(withdrawalRequests.status, TO_HANDLE));
}
