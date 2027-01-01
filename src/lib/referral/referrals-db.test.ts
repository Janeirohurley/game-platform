/**
 * The referral against the real local database: who is linked, what counts,
 * and that a reward is paid once. Creates its own accounts and removes them.
 * The settings row is put back as it was.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq, inArray, like } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { profiles } from "@/lib/db/schema/profiles";
import { gameMatches } from "@/lib/db/schema/profiles";
import { referrals, referralSettings } from "@/lib/db/schema/referrals";
import { ledgerEntries, wallets, walletTransactions } from "@/lib/db/schema/wallet";
import { ingestMatchResult } from "@/lib/profile/queries";
import { getBalanceMinor } from "@/lib/wallet/ledger";
import { getBudget, rechargeBudget } from "@/lib/wallet/budget";
import { fromSitePosting } from "@/lib/wallet/ledger";
import { postInternalMovement } from "@/lib/wallet/engine";
import { ensureWallet } from "@/lib/wallet/wallet";
import { decideReferral, ensureCode, getFriendView, getInviterView, linkFriend, listUndecided, settleReferrals } from "./referrals";
import { saveReferralSettings, type ReferralSettings } from "./settings";
import { withHistoryOpen } from "@/lib/wallet/__tests__/fund";

const local = /@(127\.0\.0\.1|localhost)[:/]/.test(process.env.DATABASE_URL ?? "");
const suite = local ? describe : describe.skip;
const RUN = `tref${randomUUID().slice(0, 6)}`;
const OPEN: ReferralSettings = { open: true, inviterAmount: 7, friendAmount: 3, maxPaid: null, unlimited: true };

let number = 0;
const made: string[] = [];

async function account(options: Partial<typeof user.$inferInsert> = {}) {
  const id = `${RUN}-${++number}`;
  const name = `${RUN}_${number}`;
  await db.insert(user).values({ id, name, email: `${id}@test.invalid`, emailVerified: true, ...options });
  await db.insert(profiles).values({ userId: id, username: name });
  made.push(id);
  return id;
}

const play = (ids: string[], options: { room?: string; left?: string[] } = {}) =>
  ingestMatchResult({
    gameId: "ludo",
    roomId: options.room ?? `${RUN}-${randomUUID()}`,
    participants: ids.map((userId, index) => ({
      userId,
      gameId: "ludo",
      outcome: index === 0 ? ("win" as const) : ("loss" as const),
      playerCount: ids.length,
      durationSeconds: 60,
      leftEarly: options.left?.includes(userId),
    })),
  });

/** An inviter and a friend who came with the code. */
async function pair(friendOptions: Partial<typeof user.$inferInsert> = {}, inviterId?: string) {
  const inviter = inviterId ?? (await account());
  const friend = await account(friendOptions);
  const linked = await linkFriend({ id: friend, emailVerified: friendOptions.emailVerified ?? true }, await ensureCode(inviter));
  expect(linked).toBe(true);
  return { inviter, friend };
}

const balance = async (id: string, currency = "PTS") => getBalanceMinor((await ensureWallet(id, currency)).id);
const referralOf = async (friend: string) => (await db.select().from(referrals).where(eq(referrals.friendId, friend)))[0];
const finish = async (friend: string) => {
  for (let i = 0; i < 3; i++) await play([friend, await account()]);
};

suite("referrals (local database)", () => {
  let before: (typeof referralSettings.$inferSelect)[] = [];

  beforeAll(async () => {
    before = await db.select().from(referralSettings);
    await rechargeBudget({ amountMinor: 1_000, direction: "add", reason: "test", adminId: RUN, idempotencyKey: RUN });
  });
  beforeEach(() => saveReferralSettings(OPEN, RUN));
  afterAll(() => withHistoryOpen(async () => {
    await db.delete(referralSettings);
    if (before.length) await db.insert(referralSettings).values(before);
    const owned = await db.select({ id: wallets.id }).from(wallets).where(inArray(wallets.userId, made));
    const ids = owned.map(({ id }) => id);
    if (ids.length) {
      const moved = await db.select({ id: walletTransactions.id }).from(walletTransactions).where(inArray(walletTransactions.walletId, ids));
      if (moved.length) await db.delete(ledgerEntries).where(inArray(ledgerEntries.transactionId, moved.map(({ id }) => id)));
      await db.delete(walletTransactions).where(inArray(walletTransactions.walletId, ids));
      await db.delete(wallets).where(inArray(wallets.id, ids));
    }
    await db.delete(walletTransactions).where(eq(walletTransactions.idempotencyKey, `recharge:${RUN}`));
    await db.delete(gameMatches).where(like(gameMatches.roomId, `${RUN}%`));
    await db.delete(user).where(inArray(user.id, made));
  }));

  test("the code follows the username, whatever its capitals, and never changes", async () => {
    const id = await account();
    const code = await ensureCode(id);
    expect(code).toBe(`${RUN}_${number}`);
    await db.update(profiles).set({ username: `${code}x` }).where(eq(profiles.userId, id));
    expect(await ensureCode(id)).toBe(code);
    expect(await linkFriend({ id: await account(), emailVerified: true }, code.toUpperCase())).toBe(true);
  });

  test("a wrong code, oneself, a banned or robot inviter, a second inviter: no link", async () => {
    const { friend } = await pair();
    const other = await account();
    const free = await account();
    const link = async (id: string, code: unknown) => linkFriend({ id, emailVerified: true }, code);
    expect(await link(free, "nobody_has_this")).toBe(false);
    expect(await link(free, "a/b ' or 1=1")).toBe(false);
    expect(await link(free, undefined)).toBe(false);
    expect(await link(other, await ensureCode(other))).toBe(false);
    expect(await link(friend, await ensureCode(other))).toBe(false);
    expect(await link(free, await ensureCode(await account({ banned: true })))).toBe(false);
    expect(await link(free, await ensureCode(await account({ isBot: true })))).toBe(false);
  });

  test("three matches against three players pay both, once", async () => {
    const { inviter, friend } = await pair();
    await play([friend, await account()]);
    await play([await account(), friend]);
    expect(await balance(inviter)).toBe(0);
    const room = `${RUN}-last`;
    const last = [friend, await account()];
    await play(last, { room });
    expect([await balance(inviter), await balance(friend)]).toEqual([7, 3]);
    await play(last, { room });
    await finish(friend);
    await settleReferrals(db, [friend]);
    expect([await balance(inviter), await balance(friend)]).toEqual([7, 3]);
    const view = await getInviterView(inviter, OPEN);
    expect(view.guests[0]).toMatchObject({ state: "paid", done: 3, received: 7 });
    expect(JSON.stringify(view)).not.toContain("@");
  });

  test("two matches ending together pay once", async () => {
    const { inviter, friend } = await pair();
    await play([friend, await account()]);
    await play([friend, await account()]);
    const [a, b] = [await account(), await account()];
    await Promise.all([play([friend, a]), play([friend, b])]);
    expect([await balance(inviter), await balance(friend)]).toEqual([7, 3]);
  });

  test("what does not count: same player, inviter, other guest, robot, left early", async () => {
    const { inviter, friend } = await pair();
    const { friend: guest } = await pair({}, inviter);
    const same = await account();
    await play([friend, same]);
    await play([friend, same]);
    await play([friend, inviter]);
    await play([friend, guest]);
    await play([friend, await account({ isBot: true })]);
    await play([friend, await account()], { left: [friend] });
    const view = await getFriendView(friend, OPEN);
    expect(view?.counted.length).toBe(1);
    expect(view?.refused.map(({ reason }) => reason)).toEqual(["same-player", "inviter", "invited", "bot", "left"]);
    expect(await balance(friend)).toBe(0);
  });

  test("a match of four players counts for one opponent", async () => {
    const { friend } = await pair();
    await play([friend, await account(), await account(), await account()]);
    expect((await getFriendView(friend, OPEN))?.counted.length).toBe(1);
  });

  test("nothing before the address is confirmed, then the reward", async () => {
    const { inviter, friend } = await pair({ emailVerified: false });
    await finish(friend);
    expect(await balance(inviter)).toBe(0);
    await db.update(user).set({ emailVerified: true }).where(eq(user.id, friend));
    await settleReferrals(db, [friend]);
    expect([await balance(inviter), await balance(friend)]).toEqual([7, 3]);
  });

  test("nobody is paid while one of the two is banned", async () => {
    const { inviter, friend } = await pair();
    await db.update(user).set({ banned: true }).where(eq(user.id, inviter));
    await finish(friend);
    expect(await balance(friend)).toBe(0);
    expect((await referralOf(friend)).qualifiedAt).toBeNull();
  });

  test("closed: no new link, no payment, and none later on its own", async () => {
    const { inviter, friend } = await pair();
    await saveReferralSettings({ ...OPEN, open: false }, RUN);
    expect(await linkFriend({ id: await account(), emailVerified: true }, await ensureCode(inviter))).toBe(false);
    await finish(friend);
    await saveReferralSettings(OPEN, RUN);
    await play([friend, await account()]);
    expect(await balance(inviter)).toBe(0);
    expect((await getInviterView(inviter, OPEN)).guests[0].state).toBe("unpaid");
  });

  test("finished while closed: the administrator pays once, or refuses once", async () => {
    const { inviter, friend } = await pair();
    const { friend: other } = await pair({}, inviter);
    await saveReferralSettings({ ...OPEN, open: false }, RUN);
    await Promise.all([finish(friend), finish(other)]);
    const [yes, no] = [(await referralOf(friend)).id, (await referralOf(other)).id];
    expect((await listUndecided()).map(({ id }) => id)).toEqual(expect.arrayContaining([yes, no]));

    await saveReferralSettings({ ...OPEN, open: false, friendAmount: null }, RUN);
    await expect(decideReferral(yes, true, "admin")).rejects.toThrow();
    await saveReferralSettings({ ...OPEN, open: false }, RUN);
    await expect(decideReferral(yes, true, inviter)).rejects.toMatchObject({ code: "forbidden" });
    const twice = await Promise.allSettled([decideReferral(yes, true, "admin"), decideReferral(yes, true, "admin")]);
    expect(twice.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect([await balance(inviter), await balance(friend)]).toEqual([7, 3]);

    await decideReferral(no, false, "admin");
    await expect(decideReferral(no, true, "admin")).rejects.toThrow();
    expect([await balance(inviter), await balance(other)]).toEqual([7, 0]);
    expect((await getFriendView(other, OPEN))?.state).toBe("none");
    expect((await listUndecided()).filter(({ id }) => id === yes || id === no)).toEqual([]);
  });

  test("a waiting friend is not paid while banned", async () => {
    const { friend } = await pair();
    await saveReferralSettings({ ...OPEN, open: false }, RUN);
    await finish(friend);
    await db.update(user).set({ banned: true }).where(eq(user.id, friend));
    await expect(decideReferral((await referralOf(friend)).id, true, "admin")).rejects.toThrow();
    expect((await referralOf(friend)).paidAt).toBeNull();
  });

  test("the database refuses to open while a choice is missing", async () => {
    for (const hole of [{ inviterAmount: null }, { friendAmount: null }, { unlimited: false }]) {
      await expect(saveReferralSettings({ ...OPEN, ...hole }, RUN)).rejects.toThrow();
    }
  });

  test("the limit of paid friends holds when two finish together", async () => {
    await saveReferralSettings({ ...OPEN, unlimited: false, maxPaid: 1 }, RUN);
    const { inviter, friend } = await pair();
    const { friend: second } = await pair({}, inviter);
    await Promise.all([finish(friend), finish(second)]);
    expect(await balance(inviter)).toBe(7);
    // The limit is the inviter's: both friends keep the gift they were promised.
    expect([await balance(friend), await balance(second)]).toEqual([3, 3]);
    expect((await getInviterView(inviter, OPEN)).guests.map(({ state }) => state).sort()).toEqual(["none", "paid"]);
    expect((await getFriendView(second, OPEN))?.state).toBe("paid");
  });

  test("a gift is in points, and a zero moves nothing", async () => {
    await saveReferralSettings({ ...OPEN, friendAmount: 0 }, RUN);
    const { inviter, friend } = await pair();
    await finish(friend);
    expect([await balance(inviter), await balance(friend)]).toEqual([7, 0]);
    expect((await referralOf(friend)).paidAt).not.toBeNull();
  });

  test("without budget the match counts, the gift waits, and is paid after a recharge", async () => {
    const { inviter, friend } = await pair();
    // Another player holds the whole budget but 9 points: the two gifts ask for 10.
    const { id: holder } = await ensureWallet(await account(), "PTS");
    const amountMinor = (await getBudget()) - 9;
    const move = (direction: "out" | "back") => {
      const posting = fromSitePosting({ walletId: holder, amountMinor });
      return postInternalMovement({
        type: "adjustment", walletId: holder, currency: "PTS", idempotencyKey: `${RUN}-${direction}`,
        posting: direction === "out" ? posting : { legs: posting.legs.map((leg) => ({ ...leg, amountMinor: -leg.amountMinor })) },
      });
    };
    await move("out");
    await finish(friend);
    expect([await balance(inviter), await balance(friend), await getBudget()]).toEqual([0, 0, 9]);
    expect((await getFriendView(friend, OPEN))?.state).toBe("unpaid");
    const { id } = await referralOf(friend);
    await expect(decideReferral(id, true, "admin")).rejects.toMatchObject({ code: "budget_low" });
    expect((await listUndecided()).map((row) => row.id)).toContain(id);
    await move("back");
    await decideReferral(id, true, "admin");
    expect([await balance(inviter), await balance(friend)]).toEqual([7, 3]);
  });

  test("a frozen wallet stops the payment, not the match", async () => {
    const { inviter, friend } = await pair();
    const { id } = await ensureWallet(friend, "PTS");
    await db.update(wallets).set({ status: "frozen" }).where(eq(wallets.id, id));
    await finish(friend);
    expect([await balance(inviter), await balance(friend)]).toEqual([0, 0]);
    expect((await getFriendView(friend, OPEN))?.counted.length).toBe(3);
    await db.update(wallets).set({ status: "active" }).where(eq(wallets.id, id));
    await play([friend, await account()]);
    expect([await balance(inviter), await balance(friend)]).toEqual([7, 3]);
  });
});
