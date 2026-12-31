/**
 * Deleting and disabling an account, against the local database: what stops
 * it, coming back, the 30 days, and where the points go. Creates its own
 * accounts and removes them. No mail is ever sent.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { and, eq, inArray, like, ne, sql } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { ACCOUNT_NOTICE } from "@/lib/account/notice";
import { db } from "@/lib/db";
import { account as credentials, session, user, verification } from "@/lib/db/schema/auth";
import { matchStakeHolds, matchStakes } from "@/lib/db/schema/match-stakes";
import { depositRequests, withdrawalRequests } from "@/lib/db/schema/points";
import { gameMatches, profiles } from "@/lib/db/schema/profiles";
import { referralCodes, referrals } from "@/lib/db/schema/referrals";
import { ledgerEntries, wallets, walletTransactions } from "@/lib/db/schema/wallet";
import {
  ensureProfileForUser,
  ensureProfilesForParticipants,
  getProfileByUserId,
  getProfileByUsername,
  getRecentMatchesForUser,
} from "@/lib/profile/queries";
import { getBudget } from "@/lib/wallet/budget";
import { getBalanceMinor } from "@/lib/wallet/ledger";
import { ensureWallet } from "@/lib/wallet/wallet";
import { fund, withHistoryOpen } from "@/lib/wallet/__tests__/fund";
import {
  confirmDeletion,
  createDeletionLink,
  daysLeft,
  DELETED_NAME,
  emptyAccount,
  emptyDueAccounts,
  eraseAgain,
  keepAccount,
  requestDeletion,
} from "./deletion";

const local = /@(127\.0\.0\.1|localhost)[:/]/.test(process.env.DATABASE_URL ?? "");
const suite = local ? describe : describe.skip;
const RUN = `tdel${randomUUID().slice(0, 6)}`;
const PASSWORD = "Essai1234!";
const DAY = 86_400_000;

let hash = "";
let number = 0;

async function player(options: Partial<typeof user.$inferInsert> = {}, points = 0) {
  const id = `${RUN}-${++number}`;
  const name = `${RUN}_${number}`;
  await db.insert(user).values({ id, name, email: `${id}@test.invalid`, emailVerified: true, image: "/x.png", ...options });
  await db.insert(profiles).values({ userId: id, username: name });
  await db.insert(credentials).values({ id, accountId: id, providerId: "credential", userId: id, password: hash, updatedAt: new Date() });
  const wallet = await ensureWallet(id, "PTS");
  if (points) await fund(wallet.id, points);
  return { id, name, email: `${id}@test.invalid`, wallet: wallet.id };
}

const read = async (id: string) => (await db.select().from(user).where(eq(user.id, id)))[0];
const sessions = (id: string) => db.$count(session, eq(session.userId, id));
const asked = (id: string, daysAgo: number, more = 0) =>
  db.update(user).set({ deletionRequestedAt: new Date(Date.now() - daysAgo * DAY + more) }).where(eq(user.id, id));
const signIn = (email: string) =>
  auth.api.signInEmail({ body: { email, password: PASSWORD }, headers: new Headers(), asResponse: true });
const ledgerTotal = async () => {
  const [{ total }] = await db.select({ total: sql<string>`coalesce(sum(${ledgerEntries.amountMinor}), 0)` }).from(ledgerEntries);
  return Number(total);
};
async function paidMatch(userId: string, status: "open" | "playing" | "settled", hold = "held") {
  const id = `${RUN}-${randomUUID()}`;
  await db.insert(matchStakes).values({ id, roomId: id, gameId: "chess", currency: "PTS", stakeMinor: 5, status });
  await db.insert(matchStakeHolds).values({ matchStakeId: id, userId, amountMinor: 5, status: hold });
  return id;
}

suite("deleting or disabling an account (local database)", () => {
  beforeAll(async () => {
    hash = await hashPassword(PASSWORD);
  });
  afterAll(() => withHistoryOpen(async () => {
    const mine = db.select({ id: wallets.id }).from(wallets).where(like(wallets.userId, `${RUN}%`));
    const moved = await db.select({ id: walletTransactions.id }).from(walletTransactions).where(inArray(walletTransactions.walletId, mine));
    if (moved.length) await db.delete(walletTransactions).where(inArray(walletTransactions.id, moved.map(({ id }) => id)));
    await db.delete(matchStakes).where(like(matchStakes.roomId, `${RUN}%`));
    await db.delete(verification).where(like(verification.value, `%${RUN}%`));
    await db.delete(user).where(like(user.id, `${RUN}%`));
  }));

  test("asked: only the date is written, every device is signed out, the points stay", async () => {
    const one = await player({}, 40);
    expect((await signIn(one.email)).status).toBe(200);
    expect(await sessions(one.id)).toBe(1);

    const link = (await createDeletionLink(one.id))!;
    // One mail a minute, and nothing before the link is confirmed.
    expect(await createDeletionLink(one.id)).toBeNull();
    expect((await read(one.id)).deletionRequestedAt).toBeNull();

    expect(await confirmDeletion("wrong")).toBeNull();
    expect(await confirmDeletion(link)).toHaveProperty("until");
    expect(await confirmDeletion(link)).toBeNull();
    const { deletionRequestedAt, ...row } = await read(one.id);
    expect(row).toMatchObject({ name: one.name, email: one.email, deletedAt: null });
    expect(daysLeft(deletionRequestedAt!)).toBe(30);
    expect([await sessions(one.id), await getBalanceMinor(one.wallet)]).toEqual([0, 40]);
    // The others do not find the profile any more.
    expect(await getProfileByUsername(one.name)).toBeNull();

    // Asked again: the first date stays.
    await asked(one.id, 10);
    const first = (await read(one.id)).deletionRequestedAt;
    await requestDeletion(one.id);
    expect((await read(one.id)).deletionRequestedAt).toEqual(first);
  });

  test("an old link is dead", async () => {
    const one = await player();
    const link = (await createDeletionLink(one.id))!;
    await db.update(verification).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(verification.value, one.id));
    expect(await confirmDeletion(link)).toBeNull();
  });

  test("signing in cancels it, and says so", async () => {
    const one = await player({}, 15);
    await requestDeletion(one.id);
    // A wrong password is not coming back.
    const wrong = await auth.api.signInEmail({ body: { email: one.email, password: "Autre1234!" }, headers: new Headers(), asResponse: true });
    expect(wrong.status).toBe(401);
    expect((await read(one.id)).deletionRequestedAt).not.toBeNull();

    const back = await signIn(one.email);
    expect(back.status).toBe(200);
    expect(back.headers.getSetCookie().some((cookie) => cookie.startsWith(`${ACCOUNT_NOTICE}=kept`))).toBe(true);
    expect((await read(one.id)).deletionRequestedAt).toBeNull();
    expect(await getBalanceMinor(one.wallet)).toBe(15);
    expect((await getProfileByUsername(one.name))?.userId).toBe(one.id);

    const again = await signIn(one.email);
    expect(again.headers.getSetCookie().some((cookie) => cookie.startsWith(ACCOUNT_NOTICE))).toBe(false);
  });

  test("the link of a mail cancels it too", async () => {
    const one = await player();
    await requestDeletion(one.id);
    // What the plugin writes when a link is asked, without its mail.
    const token = randomUUID();
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    await db.insert(verification).values({
      id: randomUUID(),
      identifier: `magic-link:${Buffer.from(digest).toString("base64url")}`,
      value: JSON.stringify({ type: "magic-link", email: one.email }),
      expiresAt: new Date(Date.now() + 60_000),
    });
    const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
    const back = await auth.handler(new Request(`${base}/api/auth/magic-link/verify?token=${token}&callbackURL=%2Fgames`));
    expect(back.status).toBe(302);
    expect(back.headers.get("location")).toEndWith("/games");
    expect(back.headers.getSetCookie().some((cookie) => cookie.startsWith(`${ACCOUNT_NOTICE}=kept`))).toBe(true);
    expect((await read(one.id)).deletionRequestedAt).toBeNull();
  });

  test("refused during a paid match, even one already left; not after", async () => {
    const one = await player();
    for (const [status, hold] of [["open", "held"], ["playing", "held"], ["playing", "forfeited"]] as const) {
      const id = await paidMatch(one.id, status, hold);
      expect(await requestDeletion(one.id)).toEqual({ refused: "match" });
      await db.update(matchStakes).set({ status: "settled" }).where(eq(matchStakes.id, id));
    }
    // Paid back before the start.
    await paidMatch(one.id, "open", "released");
    expect((await read(one.id)).deletionRequestedAt).toBeNull();
    expect(await requestDeletion(one.id)).toHaveProperty("until");
  });

  test("refused while a purchase waits; its number is erased at the end", async () => {
    const one = await player();
    const id = randomUUID();
    await db.insert(depositRequests).values({
      id, userId: one.id, amountMinor: 1, moneyMinor: 100, moneyCurrency: "BIF", reference: id, payerNumber: "79000001", idempotencyKey: id,
    });
    expect(await requestDeletion(one.id)).toEqual({ refused: "deposit" });
    await db.update(depositRequests).set({ status: "refused" }).where(eq(depositRequests.id, id));
    await asked(one.id, 31);
    expect(await emptyAccount(one.id)).toBe(true);
    expect((await db.select().from(depositRequests).where(eq(depositRequests.id, id)))[0].payerNumber).toBeNull();
  });

  test("refused while a withdrawal is waiting or accepted", async () => {
    const one = await player();
    const id = randomUUID();
    await db.insert(withdrawalRequests).values({ id, userId: one.id, walletId: one.wallet, amountMinor: 5, idempotencyKey: id });
    for (const status of ["pending", "approved"]) {
      await db.update(withdrawalRequests).set({ status }).where(eq(withdrawalRequests.id, id));
      expect(await requestDeletion(one.id)).toEqual({ refused: "withdrawal" });
    }
    await db.update(withdrawalRequests).set({ status: "rejected" }).where(eq(withdrawalRequests.id, id));
    expect(await requestDeletion(one.id)).toHaveProperty("until");
  });

  test("the last admin stays, even when two leave together", async () => {
    const [a, b] = [await player({ role: "admin" }), await player({ role: "admin" })];
    // The other admins of this copy step aside, only inside this test.
    const others = await db.select({ id: user.id }).from(user).where(and(eq(user.role, "admin"), ne(user.id, a.id), ne(user.id, b.id)));
    const ids = others.map(({ id }) => id);
    if (ids.length) await db.update(user).set({ role: "user" }).where(inArray(user.id, ids));
    try {
      const results = await Promise.all([requestDeletion(a.id), requestDeletion(b.id)]);
      expect(results.filter((result) => "until" in result)).toHaveLength(1);
      expect(results).toContainEqual({ refused: "last-admin" });
    } finally {
      if (ids.length) await db.update(user).set({ role: "admin" }).where(inArray(user.id, ids));
    }
  });

  test("a robot or an unknown account is refused", async () => {
    expect(await requestDeletion((await player({ isBot: true })).id)).toEqual({ refused: "gone" });
    expect(await requestDeletion(`${RUN}-nobody`)).toEqual({ refused: "gone" });
  });

  test("emptied after 30 days, not before, once; the points go to the site", async () => {
    const [one, friend, other] = [await player({}, 60), await player(), await player()];
    const line = (roomId: string, userId: string, against: string) =>
      ({ id: randomUUID(), roomId, userId, gameId: "ludo", outcome: "win", opponentIds: [against] });
    await db.insert(gameMatches).values([line(`${RUN}-m`, one.id, other.id), line(`${RUN}-m`, other.id, one.id)]);
    await db.insert(referralCodes).values({ userId: one.id, code: one.name });
    await db.insert(referrals).values({ id: randomUUID(), inviterId: one.id, friendId: friend.id });
    await db.insert(withdrawalRequests).values({
      id: randomUUID(), userId: one.id, walletId: one.wallet, amountMinor: 5, status: "rejected", idempotencyKey: randomUUID(), userNote: "079",
    });
    await db.insert(verification).values({
      id: randomUUID(), identifier: randomUUID(), value: JSON.stringify({ type: "magic-link", email: one.email }), expiresAt: new Date(Date.now() + DAY),
    });
    const [site, total] = [await getBudget(), await ledgerTotal()];

    // Never asked, then one minute too early.
    expect(await emptyAccount(one.id)).toBe(false);
    await asked(one.id, 30, 60_000);
    expect(await emptyAccount(one.id)).toBe(false);
    expect([await getBalanceMinor(one.wallet), (await read(one.id)).name]).toEqual([60, one.name]);

    await asked(one.id, 30, -1000);
    // Two checks at the same moment, then a later one.
    expect((await Promise.all([emptyAccount(one.id), emptyAccount(one.id)])).sort()).toEqual([false, true]);
    await emptyDueAccounts();
    expect(await emptyAccount(one.id)).toBe(false);

    const row = await read(one.id);
    expect(row).toMatchObject({ name: DELETED_NAME, emailVerified: false, image: null, role: "user" });
    expect(row.email).toEndWith(".invalid");
    expect(row.email).not.toBe(one.email);
    expect(row.deletedAt).not.toBeNull();

    // 60 points, once, under their own name; the ledger still adds up.
    expect(await getBalanceMinor(one.wallet)).toBe(0);
    expect(await getBudget()).toBe(site + 60);
    expect(await ledgerTotal()).toBe(total);
    const moves = await db.select().from(walletTransactions)
      .where(and(eq(walletTransactions.walletId, one.wallet), eq(walletTransactions.type, "adjustment")));
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({ grossAmount: 60, metadata: { kind: "account_deleted", direction: "debit" } });

    // Erased…
    expect(await db.$count(credentials, eq(credentials.userId, one.id))).toBe(0);
    expect(await db.$count(referralCodes, eq(referralCodes.userId, one.id))).toBe(0);
    expect(await db.$count(verification, like(verification.value, `%${one.email}%`))).toBe(0);
    expect((await db.select().from(withdrawalRequests).where(eq(withdrawalRequests.userId, one.id)))[0].userNote).toBeNull();
    expect(await getProfileByUserId(one.id)).toBeNull();
    // …kept…
    expect(await db.$count(gameMatches, eq(gameMatches.userId, one.id))).toBe(1);
    expect(await db.$count(referrals, eq(referrals.inviterId, one.id))).toBe(1);
    expect((await getRecentMatchesForUser(other.id))[0].opponentTags).toEqual([DELETED_NAME]);
    // …and never made again.
    await expect(ensureProfileForUser(one.id, "x")).rejects.toThrow();
    await ensureProfilesForParticipants([{ userId: one.id }]);
    expect(await getProfileByUserId(one.id)).toBeNull();
    expect((await signIn(one.email)).status).toBe(401);
    expect(await keepAccount(one.id)).toBe(false);
  });

  test("an old copy is back: who was erased since is erased again, or waits for the end of a match", async () => {
    const [free, busy] = [await player({}, 40), await player()];
    const match = await paidMatch(busy.id, "playing");
    expect(await eraseAgain([free.id, busy.id, "nobody"])).toEqual([busy.id]);
    expect((await read(free.id)).name).toBe(DELETED_NAME);
    expect(await getBalanceMinor(free.wallet)).toBe(0);
    expect(await ledgerTotal()).toBe(0);
    expect((await read(busy.id)).name).toBe(busy.name);
    await db.update(matchStakes).set({ status: "settled" }).where(eq(matchStakes.id, match));
    expect(await eraseAgain([free.id, busy.id])).toEqual([]);
  });

  test("coming back in the same second: all is kept, or all was already gone", async () => {
    for (let i = 0; i < 8; i++) {
      const one = await player({}, 10);
      await asked(one.id, 31);
      const [kept, emptied] = await Promise.all(i % 2 ? [keepAccount(one.id), emptyAccount(one.id)] : [emptyAccount(one.id), keepAccount(one.id)].reverse());
      expect(kept).toBe(!emptied);
      const row = await read(one.id);
      expect([row.name === one.name, await getBalanceMinor(one.wallet)]).toEqual([kept, kept ? 10 : 0]);
    }
  });

  test("a withdrawal open on the last day makes it wait", async () => {
    const one = await player({}, 10);
    await asked(one.id, 31);
    const id = randomUUID();
    await db.insert(withdrawalRequests).values({ id, userId: one.id, walletId: one.wallet, amountMinor: 5, idempotencyKey: id });
    expect(await emptyAccount(one.id)).toBe(false);
    await db.update(withdrawalRequests).set({ status: "rejected" }).where(eq(withdrawalRequests.id, id));
    await emptyDueAccounts();
    expect((await read(one.id)).name).toBe(DELETED_NAME);
  });

  test("disabled: signed out everywhere at once, then told until when, and why", async () => {
    const [admin, one] = [await player({ role: "admin" }), await player()];
    await Promise.all([signIn(one.email), signIn(one.email)]);
    expect(await sessions(one.id)).toBe(2);
    const cookie = (await signIn(admin.email)).headers.getSetCookie().map((line) => line.split(";")[0]).join("; ");
    await auth.api.banUser({ body: { userId: one.id, banReason: "secret", banExpiresIn: 7 * 86_400 }, headers: new Headers({ cookie }) });
    expect(await sessions(one.id)).toBe(0);

    const refused = await signIn(one.email);
    const text = await refused.text();
    expect(refused.status).toBe(403);
    expect(JSON.parse(text)).toMatchObject({ code: "BANNED_USER", until: (await read(one.id)).banExpires!.toISOString() });
    expect(JSON.parse(text).reason).toBe("secret");
    expect(await sessions(one.id)).toBe(0);

    // A ban which is over opens the door again.
    await db.update(user).set({ banExpires: new Date(Date.now() - 1000) }).where(eq(user.id, one.id));
    expect((await signIn(one.email)).status).toBe(200);
  });
});
