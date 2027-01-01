/**
 * The budget of the site, line by line, against the real local database:
 * every point comes from a recharge, and the account never goes under zero.
 * Creates its own accounts and removes them, with what they moved.
 */
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq, inArray, like, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { cashEntries } from "@/lib/db/schema/cash";
import { walletSettings } from "@/lib/db/schema/points";
import { wallets, walletTransactions } from "@/lib/db/schema/wallet";
import { adjustUserPoints, type AdjustPointsInput } from "../admin-adjustments";
import { getBudget, rechargeBudget } from "../budget";
import { postInternalMovement } from "../engine";
import { fromSitePosting, getBalanceMinor, getLedgerForTransaction, rechargePosting } from "../ledger";
import { getWalletSettings, updateWalletSettings } from "../settings";
import { ensureWallet } from "../wallet";
import {
  approveWithdrawalRequest,
  createWithdrawalRequest,
  markWithdrawalRequestPaid,
  rejectWithdrawalRequest,
} from "../withdrawal-requests";
import { withHistoryOpen } from "./fund";

const suite = /@(127\.0\.0\.1|localhost)[:/]/.test(process.env.DATABASE_URL ?? "") ? describe : describe.skip;
const RUN = `test-budget-${randomUUID().slice(0, 8)}`;
const ADMIN = `${RUN}-admin`;
const PLAYERS = [`${RUN}-a`, `${RUN}-b`];

let settings: Awaited<ReturnType<typeof getWalletSettings>>;
let start = 0;
let walletIds: string[] = [];

const recharge = (amountMinor: number, direction: "add" | "remove" = "add", key: string = randomUUID()) =>
  rechargeBudget({ amountMinor, direction, reason: "test", adminId: ADMIN, idempotencyKey: `${RUN}-${key}` });
const adjust = (over: Partial<AdjustPointsInput>) =>
  adjustUserPoints({ targetUserId: PLAYERS[0], amountMinor: 100, direction: "credit", kind: "gift", reason: "test", adminId: ADMIN, ...over });
const ask = (points: number) =>
  createWithdrawalRequest({ userId: PLAYERS[0], points, idempotencyKey: randomUUID() }).then(({ request }) => request);
/** What the site and the first player have, counted from the start of the test. */
const now = async () => [(await getBudget()) - start, await getBalanceMinor(walletIds[0])];
const waiting = async () => {
  const [row] = await db.execute<{ total: string }>(
    sql`select coalesce(sum(amount_minor), 0)::text as total from ledger_entries where account = 'hold:withdrawals'`,
  );
  return Number(row.total);
};
const cashOf = (key: "transactionId" | "withdrawalRequestId", id: string) =>
  db.select().from(cashEntries).where(eq(cashEntries[key], id));

suite("the budget of the site", () => {
  beforeAll(async () => {
    await db.insert(user).values(PLAYERS.map((id) => ({ id, name: id, email: `${id}@test.invalid` })));
    walletIds = await Promise.all(PLAYERS.map(async (id) => (await ensureWallet(id, "PTS")).id));
    settings = await getWalletSettings();
    await updateWalletSettings({ ...settings, minWithdrawalPoints: 10, sellMinorPerPoint: 9, currency: "BIF", updatedBy: ADMIN });
    start = await getBudget();
  });
  afterAll(() => withHistoryOpen(async () => {
    await db.update(walletSettings).set(settings);
    await db.delete(cashEntries).where(eq(cashEntries.adminId, ADMIN));
    await db.delete(walletTransactions).where(sql`${walletTransactions.metadata}->>'adminId' = ${ADMIN}`);
    await db.delete(walletTransactions).where(like(walletTransactions.idempotencyKey, `%${RUN}%`));
    await db.delete(user).where(inArray(user.id, PLAYERS));
  }));

  test("a recharge makes points, once, and can be taken back", async () => {
    const { transactionId } = await recharge(1_000, "add", "once");
    expect((await recharge(1_000, "add", "once")).duplicate).toBe(true);
    await expect(recharge(1_000, "remove", "once")).rejects.toMatchObject({ code: "idempotency_conflict" });
    expect(await now()).toEqual([1_000, 0]);
    expect((await getLedgerForTransaction(transactionId)).map(({ account, amountMinor }) => [account, amountMinor]).sort()).toEqual([
      ["external:manual", -1_000],
      ["fees:platform", 1_000],
    ]);
    await recharge(200, "remove");
    expect(await now()).toEqual([800, 0]);
    await expect(recharge(start + 801, "remove")).rejects.toMatchObject({ code: "budget_low" });
  });

  test("nothing else writes outside, or goes without a wallet", async () => {
    const walletId = walletIds[0];
    const outside = { legs: [{ account: "wallet", walletId, amountMinor: 5 }, { account: "external:manual", walletId: null, amountMinor: -5 }] };
    const refused = { currency: "PTS", idempotencyKey: `${RUN}-refused` };
    await expect(postInternalMovement({ ...refused, type: "adjustment", walletId, posting: outside })).rejects.toMatchObject({ code: "internal" });
    await expect(postInternalMovement({ ...refused, type: "recharge", walletId, posting: outside })).rejects.toMatchObject({ code: "internal" });
    await expect(postInternalMovement({ ...refused, type: "adjustment", walletId: null, posting: rechargePosting(5) })).rejects.toMatchObject({ code: "internal" });
    // The database says the same.
    const row = { id: randomUUID(), status: "succeeded", currency: "PTS", grossAmount: 1, netAmount: 1 };
    await expect(db.insert(walletTransactions).values({ ...row, type: "adjustment", walletId: null }).execute()).rejects.toThrow();
    await expect(db.insert(walletTransactions).values({ ...row, type: "recharge", walletId }).execute()).rejects.toThrow();
    expect(await now()).toEqual([800, 0]);
  });

  test("a sale moves the points and writes the money, once for two clicks", async () => {
    const sale = { kind: "sale" as const, amountMinor: 300, moneyMinor: 3_000, idempotencyKey: `${RUN}-sale` };
    const both = await Promise.all([adjust(sale), adjust(sale)]);
    expect(both.map(({ duplicate }) => duplicate).sort()).toEqual([false, true]);
    expect(await now()).toEqual([500, 300]);
    await expect(adjust({ ...sale, kind: "gift", moneyMinor: undefined })).rejects.toMatchObject({ code: "idempotency_conflict" });
    const lines = await cashOf("transactionId", both[0].transactionId);
    expect(lines.map(({ kind, amountMinor, currency }) => [kind, amountMinor, currency])).toEqual([["sale", 3_000, "BIF"]]);
  });

  test("a gift and a correction move points, never money", async () => {
    const gift = await adjust({ amountMinor: 50 });
    await adjust({ amountMinor: 50, direction: "debit", kind: "correction" });
    expect(await now()).toEqual([500, 300]);
    expect(await cashOf("transactionId", gift.transactionId)).toEqual([]);
    await expect(adjust({ kind: "sale" })).rejects.toMatchObject({ code: "validation" });
    await expect(adjust({ moneyMinor: 10 })).rejects.toMatchObject({ code: "validation" });
    await expect(adjust({ direction: "debit" })).rejects.toMatchObject({ code: "validation" });
  });

  test("a sale bigger than the budget writes nothing", async () => {
    const budget = await getBudget();
    const tooMuch = { kind: "sale" as const, amountMinor: budget + 1, moneyMinor: 10, idempotencyKey: `${RUN}-big` };
    await expect(adjust(tooMuch)).rejects.toMatchObject({ code: "budget_low", details: { balance: budget } });
    expect(await now()).toEqual([500, 300]);
    expect(await db.$count(cashEntries, like(cashEntries.idempotencyKey, `%${RUN}-big`))).toBe(0);
  });

  test("two sales together never go past the budget", async () => {
    const amountMinor = (await getBudget()) - 100;
    const results = await Promise.allSettled(
      PLAYERS.map((targetUserId) => adjust({ targetUserId, amountMinor, kind: "sale", moneyMinor: 10 })),
    );
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await getBudget()).toBe(100);
    const winner = results.findIndex(({ status }) => status === "fulfilled");
    await adjust({ targetUserId: PLAYERS[winner], amountMinor, direction: "debit", kind: "correction" });
    expect(await now()).toEqual([500, 300]);
  });

  test("a withdrawal waits, comes back when refused, and returns to the site when paid", async () => {
    const before = await waiting();
    const refused = await ask(100);
    expect([await now(), await waiting()]).toEqual([[500, 200], before + 100]);
    await rejectWithdrawalRequest({ requestId: refused.id, adminId: ADMIN, reason: "test" });
    expect([await now(), await waiting()]).toEqual([[500, 300], before]);

    const paid = await ask(100);
    await updateWalletSettings({ ...(await getWalletSettings()), sellMinorPerPoint: 5, updatedBy: ADMIN });
    await approveWithdrawalRequest({ requestId: paid.id, adminId: ADMIN });
    expect(await waiting()).toBe(before + 100);
    await Promise.all([1, 2].map(() => markWithdrawalRequestPaid({ requestId: paid.id, adminId: ADMIN })));
    expect([await now(), await waiting()]).toEqual([[600, 200], before]);
    // The amount fixed when it was asked, not the price of today.
    expect((await cashOf("withdrawalRequestId", paid.id)).map(({ kind, amountMinor }) => [kind, amountMinor])).toEqual([["withdrawal", -900]]);
  });

  test("many movements together end without a deadlock, and balance", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 12 }, (_, index) =>
        index % 3 === 0
          ? recharge(5)
          : postInternalMovement({
              type: "adjustment",
              walletId: walletIds[index % 2],
              currency: "PTS",
              posting: fromSitePosting({ walletId: walletIds[index % 2], amountMinor: 1 }),
              idempotencyKey: `${RUN}-many-${index}`,
            }),
      ),
    );
    expect(results.filter(({ status }) => status === "rejected")).toEqual([]);
    const own = await db.select({ id: wallets.id }).from(wallets).where(inArray(wallets.userId, PLAYERS));
    expect(own.length).toBe(2);
    const [{ total }] = await db.execute<{ total: string }>(sql`select sum(amount_minor)::text as total from ledger_entries`);
    expect(Number(total)).toBe(0);
  });
});
