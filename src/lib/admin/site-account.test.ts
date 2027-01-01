/**
 * The three cards of « Compte du site » agree after every kind of movement,
 * against the real local database. Creates its own accounts and removes them.
 */
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq, like, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { cashEntries } from "@/lib/db/schema/cash";
import { walletTransactions } from "@/lib/db/schema/wallet";
import { adminAdjustPointsSchema } from "@/lib/validation/wallet";
import { adjustUserPoints } from "@/lib/wallet/admin-adjustments";
import { rechargeBudget } from "@/lib/wallet/budget";
import { postInternalMovement } from "@/lib/wallet/engine";
import { fromSitePosting, invert } from "@/lib/wallet/ledger";
import { getWalletSettings } from "@/lib/wallet/settings";
import { ensureWallet } from "@/lib/wallet/wallet";
import { approveWithdrawalRequest, createWithdrawalRequest, markWithdrawalRequestPaid } from "@/lib/wallet/withdrawal-requests";
import { withHistoryOpen } from "@/lib/wallet/__tests__/fund";

mock.module("server-only", () => ({}));
const { getPointsSources, isBudgetLow, listSiteEntries } = await import("./site-account");
const { getTransactionDetailAdmin, listTransactionsAdmin } = await import("./wallet-queries");

const suite = /@(127\.0\.0\.1|localhost)[:/]/.test(process.env.DATABASE_URL ?? "") ? describe : describe.skip;
const RUN = `test-site-${randomUUID().slice(0, 8)}`;
const [ADMIN, PLAYER] = [`${RUN}-admin`, `${RUN}-player`];

type Sources = Awaited<ReturnType<typeof getPointsSources>>;
let start: Sources;

/** The equalities of the page, then what changed since the start. */
async function changed() {
  const now = await getPointsSources();
  expect(now.gap).toBe(0);
  expect(now.recharged + now.added + now.gifts - now.out).toBe(now.players + now.pots + now.waiting + now.site);
  const kinds = Object.entries(now.kinds);
  expect(kinds.reduce((sum, [, { total }]) => sum + total, 0)).toBe(now.site);
  // The lines « before » never move again.
  expect([now.added, now.gifts, now.out]).toEqual([start.added, start.gifts, start.out]);
  const places = (["recharged", "players", "waiting", "site"] as const).map((key) => [key, now[key] - start[key]] as const);
  const moved = kinds.map(([key, { total }]) => [key, total - start.kinds[key as keyof Sources["kinds"]].total] as const);
  return Object.fromEntries([...places, ...moved].filter(([, value]) => value !== 0));
}

const adjust = (over: object) =>
  adjustUserPoints({ targetUserId: PLAYER, amountMinor: 100, direction: "credit", kind: "gift", reason: "test", adminId: ADMIN, ...over });

suite("the account of the site", () => {
  beforeAll(async () => {
    await db.insert(user).values({ id: PLAYER, name: PLAYER, email: `${PLAYER}@test.invalid` });
    await ensureWallet(PLAYER, "PTS");
    start = await getPointsSources();
  });
  afterAll(() => withHistoryOpen(async () => {
    await db.delete(cashEntries).where(eq(cashEntries.adminId, ADMIN));
    await db.delete(walletTransactions).where(sql`${walletTransactions.metadata}->>'adminId' = ${ADMIN}`);
    await db.delete(walletTransactions).where(like(walletTransactions.idempotencyKey, `%${RUN}%`));
    await db.delete(user).where(eq(user.id, PLAYER));
  }));

  test("the cards agree after every kind of movement", async () => {
    const { minWithdrawalPoints: least } = await getWalletSettings();
    const recharge = (amountMinor: number, direction: "add" | "remove") =>
      rechargeBudget({ amountMinor, direction, reason: "test", adminId: ADMIN, idempotencyKey: `${RUN}-${direction}` });
    const big = least + 10_000;
    await recharge(big + 50, "add");
    await recharge(50, "remove");
    expect(await changed()).toEqual({ recharged: big, site: big, recharge: big });

    await adjust({ kind: "sale", amountMinor: least + 500, moneyMinor: 1_000 });
    await adjust({ amountMinor: 300 });
    let sold = { recharged: big, recharge: big, sale: -(least + 500), gift: -300 };
    expect(await changed()).toEqual({ ...sold, players: least + 800, site: 9_200 });

    const { request } = await createWithdrawalRequest({ userId: PLAYER, points: least, idempotencyKey: randomUUID() });
    expect(await changed()).toEqual({ ...sold, players: 800, waiting: least, site: 9_200 });
    await approveWithdrawalRequest({ requestId: request.id, adminId: ADMIN });
    await markWithdrawalRequestPaid({ requestId: request.id, adminId: ADMIN });
    expect(await changed()).toEqual({ ...sold, players: 800, withdrawal: least, site: 9_200 + least });

    await adjust({ kind: "correction", direction: "debit", amountMinor: 200 });
    const wallet = await ensureWallet(PLAYER, "PTS");
    const move = (key: string, metadata: object, amountMinor: number) => {
      const posting = fromSitePosting({ walletId: wallet.id, amountMinor: Math.abs(amountMinor) });
      return postInternalMovement({
        type: "adjustment",
        walletId: wallet.id,
        currency: "PTS",
        posting: amountMinor > 0 ? posting : invert(posting),
        idempotencyKey: `${RUN}-${key}`,
        metadata: { ...metadata },
      });
    };
    await move("referral", { referralId: RUN }, 25);
    await move("deleted", { kind: "account_deleted" }, -40);
    sold = { ...sold, gift: -325 };
    expect(await changed()).toEqual({ ...sold, players: 585, withdrawal: least, correction: 200, deleted: 40, site: 9_415 + least });
  });

  test("the list shows every line, and a filter keeps the account after each", async () => {
    const all = await listSiteEntries({ page: 1, pageSize: 8 });
    const { site } = await getPointsSources();
    expect(all.map(({ kind }) => kind)).toEqual(["deleted", "gift", "correction", "withdrawal", "gift", "sale", "recharge", "recharge"]);
    expect(all[0].balance).toBe(site);
    expect(all.slice(0, 6).every(({ name }) => name === PLAYER)).toBe(true);
    const [sale] = await listSiteEntries({ page: 1, pageSize: 1, kind: "sale" });
    expect(sale).toEqual(all[5]);
  });

  test("the movements show the site in place of a player", async () => {
    for (const type of ["recharge", "withdrawal_paid"] as const) {
      const { rows: [row], total } = await listTransactionsAdmin({ search: "", type, page: 1, pageSize: 1 });
      expect(total).toBeGreaterThan(0);
      expect(row.name).toBe("Compte du site");
      expect(Math.abs(row.delta)).toBe(row.tx.grossAmount);
      expect((await getTransactionDetailAdmin(row.tx.id))!.ledger.map(({ amountMinor }) => amountMinor).reduce((a, b) => a + b)).toBe(0);
    }
  });
});

test("the budget is low at its number or under, and always when empty", () => {
  expect([2_001, 2_000, 0].map((site) => isBudgetLow({ site, low: 2_000 }))).toEqual([false, true, true]);
  expect([1, 0].map((site) => isBudgetLow({ site, low: null }))).toEqual([false, true]);
});

test("only a sale has a price, and only a correction takes points back", () => {
  const base = { targetUserId: "a", amount: 10, direction: "credit", reason: "raison", idempotencyKey: "12345678" };
  const sale = { ...base, kind: "sale", moneyMinor: 100, currency: "BIF" };
  const ok = (value: object) => adminAdjustPointsSchema.safeParse(value).success;
  expect(adminAdjustPointsSchema.parse({ ...sale, reason: " " }).reason).toBe("Vente");
  expect([ok({ ...base, kind: "gift" }), ok({ ...base, kind: "correction", direction: "debit" })]).toEqual([true, true]);
  expect(
    [
      { ...sale, moneyMinor: undefined },
      { ...sale, moneyMinor: 0 },
      { ...sale, direction: "debit" },
      { ...sale, idempotencyKey: undefined },
      { ...base, kind: "gift", moneyMinor: 100 },
      { ...base, kind: "gift", direction: "debit" },
      { ...base, kind: "gift", reason: " " },
      base,
    ].filter(ok),
  ).toEqual([]);
});
