/**
 * Manual points layer — the money-critical invariants, against the real
 * database:
 *   - simultaneous withdrawal requests can never double-spend;
 *   - an insufficient balance rolls the request back (no orphan row);
 *   - a rejection restores exactly once, and re-rejecting is a no-op;
 *   - admin credit/debit is append-only and requires a reason;
 *   - tariffs reject nonsensical values.
 *
 * Skipped when DATABASE_URL is absent. Creates its own users and removes
 * them afterwards. Points are the PTS currency (exponent 0).
 */

import "dotenv/config";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { walletSettings, withdrawalRequests } from "@/lib/db/schema/points";
import {
  ledgerEntries,
  wallets,
  walletTransactions,
} from "@/lib/db/schema/wallet";
import { WalletError } from "../errors";
import { getBalanceMinor } from "../ledger";
import { POINTS_CURRENCY } from "../points-types";
import { adjustUserPoints } from "../admin-adjustments";
import { rechargeBudget } from "../budget";
import { ensureWallet } from "../wallet";
import {
  approveWithdrawalRequest,
  createWithdrawalRequest,
  markWithdrawalRequestPaid,
  rejectWithdrawalRequest,
} from "../withdrawal-requests";
import {
  getWalletSettings,
  updateWalletSettings,
} from "../settings";
import { withHistoryOpen } from "./fund";

const HAS_DB = !!process.env.DATABASE_URL;
const dbSuite = HAS_DB ? describe : describe.skip;

const USER = `test-points-${randomUUID().slice(0, 12)}`;
const ADMIN = "test-admin-points";

let walletId = "";
let originalSettings: Awaited<ReturnType<typeof getWalletSettings>> | null = null;

async function balance(): Promise<number> {
  return getBalanceMinor(walletId);
}

function idem(): string {
  return randomUUID();
}

dbSuite("manual points (database)", () => {
  beforeAll(async () => {
    await rechargeBudget({ amountMinor: 10_000, direction: "add", reason: "test", adminId: ADMIN, idempotencyKey: USER });
    await db.insert(user).values({
      id: USER,
      name: "Points Test",
      email: `${USER}@example.test`,
    });
    walletId = (await ensureWallet(USER, POINTS_CURRENCY)).id;
    originalSettings = await getWalletSettings();
    // Keep the configured minimum reachable with small test amounts.
    await updateWalletSettings({
      ...originalSettings,
      minWithdrawalPoints: 100,
      updatedBy: ADMIN,
    });
  }, 120_000);

  afterAll(() => withHistoryOpen(async () => {
    if (originalSettings) {
      await db.update(walletSettings).set(originalSettings);
    }
    const txScope = sql`(select id from wallet_transactions where wallet_id = ${walletId})`;
    await db.delete(walletTransactions).where(eq(walletTransactions.idempotencyKey, `recharge:${USER}`));
    await db
      .delete(withdrawalRequests)
      .where(eq(withdrawalRequests.userId, USER));
    await db.delete(ledgerEntries).where(sql`transaction_id in ${txScope}`);
    await db.delete(walletTransactions).where(eq(walletTransactions.walletId, walletId));
    await db.delete(wallets).where(eq(wallets.userId, USER));
    await db.delete(user).where(eq(user.id, USER));
  }), 120_000);

  test("adjustment credits then debits, append-only", async () => {
    const credited = await adjustUserPoints({
      targetUserId: USER,
      amountMinor: 1_000,
      direction: "credit",
      kind: "correction",
      reason: "test funding",
      adminId: ADMIN,
    });
    expect(credited.balanceMinor).toBe(1_000);

    const debited = await adjustUserPoints({
      targetUserId: USER,
      amountMinor: 200,
      direction: "debit",
      kind: "correction",
      reason: "test correction",
      adminId: ADMIN,
    });
    expect(debited.balanceMinor).toBe(800);
    expect(await balance()).toBe(800);

    await expect(
      adjustUserPoints({
        targetUserId: USER,
        amountMinor: 10,
        direction: "credit",
        kind: "correction",
        reason: "   ",
        adminId: ADMIN,
      }),
    ).rejects.toBeInstanceOf(WalletError);
  }, 120_000);

  test("insufficient balance rolls back the request and the debit", async () => {
    const before = await balance();
    await expect(
      createWithdrawalRequest({
        userId: USER,
        points: before + 1_000,
        idempotencyKey: idem(),
      }),
    ).rejects.toBeInstanceOf(WalletError);

    const rows = await db
      .select()
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.userId, USER));
    expect(rows.length).toBe(0);
    expect(await balance()).toBe(before);
  }, 120_000);

  test("simultaneous requests with the same key debit exactly once", async () => {
    const before = await balance();
    const key = idem();
    const [first, second] = await Promise.all([
      createWithdrawalRequest({ userId: USER, points: 100, idempotencyKey: key }),
      createWithdrawalRequest({ userId: USER, points: 100, idempotencyKey: key }),
    ]);

    expect(first.request.id).toBe(second.request.id);
    expect([first.duplicate, second.duplicate].filter(Boolean).length).toBe(1);
    expect(await balance()).toBe(before - 100);

    const debits = await db
      .select()
      .from(walletTransactions)
      .where(
        sql`${walletTransactions.walletId} = ${walletId} and ${walletTransactions.type} = 'withdrawal'`,
      );
    expect(debits.length).toBe(1);
  }, 120_000);

  test("simultaneous distinct requests cannot overdraw", async () => {
    const before = await balance();
    const results = await Promise.allSettled([
      createWithdrawalRequest({
        userId: USER,
        points: before,
        idempotencyKey: idem(),
      }),
      createWithdrawalRequest({
        userId: USER,
        points: before,
        idempotencyKey: idem(),
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
      WalletError,
    );
    expect(await balance()).toBe(0);
  }, 120_000);

  test("rejection restores exactly once, and re-rejecting is a no-op", async () => {
    await adjustUserPoints({
      targetUserId: USER,
      amountMinor: 1_000,
      direction: "credit",
      kind: "correction",
      reason: "test refund funding",
      adminId: ADMIN,
    });
    const before = await balance();
    expect(before).toBe(1_000);

    const created = await createWithdrawalRequest({
      userId: USER,
      points: 400,
      idempotencyKey: idem(),
    });
    expect(await balance()).toBe(600);

    const first = await rejectWithdrawalRequest({
      requestId: created.request.id,
      adminId: ADMIN,
      reason: "test rejection",
    });
    expect(first.duplicate).toBe(false);
    expect(await balance()).toBe(1_000);

    const second = await rejectWithdrawalRequest({
      requestId: created.request.id,
      adminId: ADMIN,
      reason: "test rejection again",
    });
    expect(second.duplicate).toBe(true);
    expect(await balance()).toBe(1_000);

    const refunds = await db
      .select()
      .from(walletTransactions)
      .where(
        sql`${walletTransactions.walletId} = ${walletId} and ${walletTransactions.type} = 'refund' and ${walletTransactions.metadata}->>'withdrawalRequestId' = ${created.request.id}`,
      );
    expect(refunds.length).toBe(1);
  }, 120_000);

  test("tariff updates reject nonsensical values and persist valid ones", async () => {
    const current = await getWalletSettings();

    await expect(
      updateWalletSettings({
        ...current,
        buyMinorPerPoint: 0,
        updatedBy: ADMIN,
      }),
    ).rejects.toBeInstanceOf(WalletError);

    const updated = await updateWalletSettings({
      ...current,
      buyMinorPerPoint: 7,
      sellMinorPerPoint: 5,
      updatedBy: ADMIN,
    });
    expect(updated.buyMinorPerPoint).toBe(7);
    // The old rate stays as it was.
    expect(updated.buyPointsPerUnit).toBe(current.buyPointsPerUnit);
    expect(updated.sellMinorPerPoint).toBe(5);

    const cleared = await updateWalletSettings({
      ...updated,
      buyMinorPerPoint: null,
      updatedBy: ADMIN,
    });
    expect(cleared.buyMinorPerPoint).toBeNull();
  }, 120_000);

  test("the payout is fixed when the request is sent", async () => {
    const settings = await getWalletSettings();
    await adjustUserPoints({
      targetUserId: USER,
      amountMinor: 200,
      direction: "credit",
      kind: "correction",
      reason: "test payout funding",
      adminId: ADMIN,
    });
    const { request } = await createWithdrawalRequest({
      userId: USER,
      points: 200,
      idempotencyKey: idem(),
    });
    expect(request.payoutMinor).toBe(settings.sellMinorPerPoint * 200);
    expect(request.payoutCurrency).toBe(settings.currency);

    await updateWalletSettings({
      ...settings,
      sellMinorPerPoint: settings.sellMinorPerPoint + 3,
      updatedBy: ADMIN,
    });
    const [after] = await db
      .select()
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.id, request.id));
    expect(after.payoutMinor).toBe(request.payoutMinor);
  }, 120_000);

  test("nobody decides about their own points", async () => {
    await expect(
      adjustUserPoints({ targetUserId: USER, amountMinor: 1, direction: "credit", kind: "gift", reason: "me", adminId: USER }),
    ).rejects.toMatchObject({ code: "forbidden" });
    await adjustUserPoints({ targetUserId: USER, amountMinor: 300, direction: "credit", kind: "gift", reason: "test", adminId: ADMIN });
    const { request } = await createWithdrawalRequest({ userId: USER, points: 100, idempotencyKey: idem() });
    await expect(approveWithdrawalRequest({ requestId: request.id, adminId: USER })).rejects.toMatchObject({ code: "forbidden" });
    await approveWithdrawalRequest({ requestId: request.id, adminId: ADMIN });
    await expect(markWithdrawalRequestPaid({ requestId: request.id, adminId: USER })).rejects.toMatchObject({ code: "forbidden" });
  }, 120_000);

  test("an approved request stays with its administrator, until they are not one", async () => {
    const taker = `${USER}-taker`;
    await db.insert(user).values({ id: taker, name: "Taker", email: `${taker}@example.test`, role: "admin" });
    try {
      const { request } = await createWithdrawalRequest({ userId: USER, points: 100, idempotencyKey: idem() });
      await approveWithdrawalRequest({ requestId: request.id, adminId: taker });
      const other = { requestId: request.id, adminId: ADMIN };
      await expect(markWithdrawalRequestPaid(other)).rejects.toMatchObject({ details: { takenBy: "Taker" } });
      await expect(rejectWithdrawalRequest({ ...other, reason: "test" })).rejects.toMatchObject({ code: "forbidden" });
      await db.update(user).set({ role: "user" }).where(eq(user.id, taker));
      expect((await rejectWithdrawalRequest({ ...other, reason: "test" })).request.status).toBe("rejected");
    } finally {
      await db.delete(user).where(eq(user.id, taker));
    }
  }, 120_000);
});
