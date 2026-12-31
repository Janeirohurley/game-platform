/** Blocking the points of an account, against the copy of the local database. */
import { afterAll, beforeAll, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq, inArray, like } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { withdrawalRequests } from "@/lib/db/schema/points";
import { wallets, walletTransactions } from "@/lib/db/schema/wallet";
import { adjustUserPoints } from "./admin-adjustments";
import { fund, withHistoryOpen } from "./__tests__/fund";
import { createDeposit } from "./deposit-requests";
import { postInternalMovement } from "./engine";
import { setFrozen } from "./freeze";
import { getBalanceMinor, stakePosting, stakeRefundPosting } from "./ledger";
import { getWalletOverview } from "./queries";
import { ensureWallet } from "./wallet";
import { approveWithdrawalRequest, createWithdrawalRequest, markWithdrawalRequestPaid } from "./withdrawal-requests";

const RUN = `tfreeze${randomUUID().slice(0, 6)}`;
const id = `${RUN}-1`;
let wallet = "";

beforeAll(async () => {
  await db.insert(user).values({ id, name: RUN, email: `${id}@test.invalid`, emailVerified: true });
  wallet = (await ensureWallet(id, "PTS")).id;
  await fund(wallet, 1000);
});
afterAll(() => withHistoryOpen(async () => {
  const mine = db.select({ id: wallets.id }).from(wallets).where(like(wallets.userId, `${RUN}%`));
  await db.delete(withdrawalRequests).where(eq(withdrawalRequests.userId, id));
  await db.delete(walletTransactions).where(inArray(walletTransactions.walletId, mine));
  await db.delete(user).where(like(user.id, `${RUN}%`));
}));

const stake = (key: string, back = false) =>
  postInternalMovement({
    type: back ? "refund" : "stake",
    walletId: wallet,
    currency: "PTS",
    posting: (back ? stakeRefundPosting : stakePosting)({ walletId: wallet, roomId: RUN, amountMinor: 10 }),
    idempotencyKey: `${RUN}:${key}`,
  });
const reasonOf = (promise: Promise<unknown>) => promise.then(() => "passed", (error) => error.details);

test("frozen: nothing is spent, what is owed arrives, an administrator still corrects", async () => {
  await stake("before");
  const { request } = await createWithdrawalRequest({ userId: id, points: 200, idempotencyKey: "one" });
  await approveWithdrawalRequest({ requestId: request.id, adminId: "admin" });
  await setFrozen(id, "Je vérifie");

  expect(await reasonOf(stake("after"))).toMatchObject({ reason: "frozen" });
  expect(await reasonOf(createWithdrawalRequest({ userId: id, points: 200, idempotencyKey: "two" }))).toMatchObject({ reason: "frozen" });
  const purchase = { userId: id, moneyMinor: 1000, currency: "BIF", points: 10, reference: RUN.toUpperCase(), payerNumber: null, idempotencyKey: "buy" };
  expect(await reasonOf(createDeposit(purchase))).toMatchObject({ reason: "frozen" });
  // The player knows that it is frozen, and why.
  expect((await getWalletOverview(id, "PTS")).wallet).toMatchObject({ status: "frozen", frozenReason: "Je vérifie" });
  await stake("back", true);
  await adjustUserPoints({ targetUserId: id, amountMinor: 50, direction: "debit", kind: "correction", reason: "Essai", adminId: "admin" });
  expect(await getBalanceMinor(wallet)).toBe(1000 - 200 - 50);

  // Never paid without having read the warning.
  expect(await reasonOf(markWithdrawalRequestPaid({ requestId: request.id, adminId: "admin" }))).toMatchObject({ unseen: true });

  await setFrozen(id, null);
  await stake("free");
  expect(await getBalanceMinor(wallet)).toBe(740);
});

test("an excluded account stays frozen", async () => {
  await db.update(user).set({ excludedAt: new Date() }).where(eq(user.id, id));
  expect(await reasonOf(setFrozen(id, null))).toMatchObject({ excluded: true });
});
