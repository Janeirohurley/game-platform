/** The gifts of the referral stay in the site, against the real database. */
import "dotenv/config";
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { rechargeBudget } from "../budget";
import { postInternalMovement } from "../engine";
import { getGiftMinor } from "../gifts";
import { fromSitePosting, getBalanceMinor, payoutPosting, stakePosting, stakeRefundPosting } from "../ledger";
import { ensureWallet } from "../wallet";
import { createWithdrawalRequest, rejectWithdrawalRequest } from "../withdrawal-requests";
import { fund } from "./fund";

const suite = process.env.DATABASE_URL?.includes("game_arena_test") ? describe : describe.skip;

suite("gifts of the referral (database)", () => {
  let id = "";
  let walletId = "";
  const base = () => ({ walletId, currency: "PTS", idempotencyKey: randomUUID() });
  const gift = (amountMinor: number) =>
    postInternalMovement({ ...base(), type: "adjustment", posting: fromSitePosting({ walletId, amountMinor }), metadata: { referralId: randomUUID() } });
  const stake = (roomId: string, amountMinor: number) =>
    postInternalMovement({ ...base(), type: "stake", posting: stakePosting({ walletId, roomId, amountMinor }), metadata: { roomId } });
  const ask = (points: number) =>
    createWithdrawalRequest({ userId: id, points, idempotencyKey: randomUUID() }).then(({ request }) => request, (error) => error.details?.gift ?? error.code);
  const state = async () => [await getBalanceMinor(walletId), await getGiftMinor(walletId)];

  beforeAll(async () => {
    await rechargeBudget({ amountMinor: 10_000, direction: "add", reason: "test", adminId: "admin", idempotencyKey: randomUUID() });
  });
  beforeEach(async () => {
    id = `test-gift-${randomUUID()}`;
    await db.insert(user).values({ id, name: id, email: `${id}@example.test` });
    walletId = (await ensureWallet(id, "PTS")).id;
  });

  test("a gift alone cannot leave, even after buying one point", async () => {
    await gift(500);
    expect(await ask(500)).toBe(500);
    await fund(walletId, 1);
    expect(await ask(500)).toBe(500);
    expect(await state()).toEqual([501, 500]);
  });

  test("bought points leave, two sends at once do not take the gift, a refusal unlocks nothing", async () => {
    await gift(500);
    await fund(walletId, 1_000);
    const sent = await Promise.all([ask(1_000), ask(1_000)]);
    expect(sent.filter((one) => one === 500 || one === "insufficient_funds")).toHaveLength(1);
    expect(await state()).toEqual([500, 500]);
    await rejectWithdrawalRequest({ requestId: sent.find((one) => one.id).id, adminId: "admin", reason: "test" });
    expect(await state()).toEqual([1_500, 500]);
  });

  test("an entry paid then given back unlocks nothing; a win can be withdrawn, not the gift", async () => {
    await gift(500);
    const cancelled = randomUUID();
    await stake(cancelled, 500);
    await postInternalMovement({ ...base(), type: "refund", posting: stakeRefundPosting({ walletId, roomId: cancelled, amountMinor: 500 }), metadata: { roomId: cancelled } });
    expect(await state()).toEqual([500, 500]);

    const won = randomUUID();
    await stake(won, 500);
    const other = `test-gift-${randomUUID()}`;
    await db.insert(user).values({ id: other, name: other, email: `${other}@example.test` });
    const theirs = (await ensureWallet(other, "PTS")).id;
    await fund(theirs, 500);
    await postInternalMovement({ ...base(), walletId: theirs, type: "stake", posting: stakePosting({ walletId: theirs, roomId: won, amountMinor: 500 }), metadata: { roomId: won } });
    await postInternalMovement({
      ...base(), type: "payout", metadata: { roomId: won },
      posting: payoutPosting({ roomId: won, potMinor: 1_000, rakeMinor: 0, payouts: [{ walletId, amountMinor: 1_000 }] }),
    });
    expect(await state()).toEqual([1_000, 500]);
  });

  test("a gift lost in a match is gone: the points bought later are free", async () => {
    await gift(500);
    await stake(randomUUID(), 500);
    expect(await state()).toEqual([0, 0]);
    await fund(walletId, 300);
    expect(await state()).toEqual([300, 0]);
    expect((await ask(300)).status).toBe("pending");
  });
});
