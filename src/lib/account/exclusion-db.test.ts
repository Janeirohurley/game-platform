/**
 * Excluding, lifting and erasing, against the copy of the local database: who
 * is kept out, where the points go, and that nothing is ever given twice.
 */
import { afterAll, beforeAll, beforeEach, expect, mock, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, like, sql } from "drizzle-orm";

mock.module("server-only", () => ({}));
let serverAnswers = true;
const rooms = await import("@/lib/admin/realtime-rooms");
mock.module("@/lib/admin/realtime-rooms", () => ({ ...rooms, removeFromTable: async () => serverAnswers }));

import { db } from "@/lib/db";
import { connections, exclusions } from "@/lib/db/schema/account-file";
import { session, user } from "@/lib/db/schema/auth";
import { matchStakes } from "@/lib/db/schema/match-stakes";
import { walletSettings, withdrawalRequests } from "@/lib/db/schema/points";
import { profiles } from "@/lib/db/schema/profiles";
import { ledgerEntries, wallets, walletTransactions } from "@/lib/db/schema/wallet";
import { fund, withHistoryOpen } from "@/lib/wallet/__tests__/fund";
import { getBalanceMinor } from "@/lib/wallet/ledger";
import { enterPaidMatch, openPaidMatch, settlePaidMatch, startPaidMatch } from "@/lib/wallet/paid-matches";
import { getWalletSettings, updatePaidSettings, type WalletSettingsRow } from "@/lib/wallet/settings";
import { ensureWallet } from "@/lib/wallet/wallet";
import { createWithdrawalRequest } from "@/lib/wallet/withdrawal-requests";
import { blockedBy } from "./blocked-address";

const { eraseExcluded, excludeAccount, finishExclusion, getOwed, liftExclusion } = await import("./exclusion");

const RUN = `texcl${randomUUID().slice(0, 6)}`;
let before: WalletSettingsRow;
let number = 0;

async function player(points = 0) {
  const id = `${RUN}-${++number}`;
  const email = `${id}@test.invalid`;
  await db.insert(user).values({ id, name: id, email, emailVerified: true });
  await db.insert(profiles).values({ userId: id, username: `${RUN}_${number}` });
  await db.insert(session).values({ id, token: id, userId: id, expiresAt: new Date(Date.now() + 86_400_000), updatedAt: new Date(), ipAddress: "10.1.2.3" });
  const wallet = (await ensureWallet(id, "PTS")).id;
  if (points) await fund(wallet, points);
  return { id, email, wallet };
}
type Player = Awaited<ReturnType<typeof player>>;

async function match(winner: Player, loser: Player, amount: number, over = true) {
  const roomId = `${RUN}-${randomUUID()}`;
  const seats = [winner, loser].map(({ id }) => ({ userId: id, seatId: randomUUID() }));
  await openPaidMatch({ roomId, gameId: "chess", amount, split: [100], players: 2, seat: seats[0] });
  await enterPaidMatch({ roomId, amount, seat: seats[1], hostId: winner.id });
  await startPaidMatch({ roomId, seatIds: seats.map(({ seatId }) => seatId) });
  const end = () =>
    settlePaidMatch({ roomId, outcomes: [{ userId: winner.id, outcome: "win", place: 1 }, { userId: loser.id, outcome: "loss", place: 2 }] });
  if (over) await end();
  return end;
}
const balances = (...people: Player[]) => Promise.all(people.map(({ wallet }) => getBalanceMinor(wallet)));
const total = async () => (await db.select({ sum: sql<number>`coalesce(sum(${ledgerEntries.amountMinor}), 0)::float8` }).from(ledgerEntries))[0].sum;
const read = async ({ id }: Player) => (await db.select().from(user).where(eq(user.id, id)))[0];
const exclude = (one: Player, over: Partial<Parameters<typeof excludeAccount>[0]> = {}) =>
  excludeAccount({ userId: one.id, adminId: "admin", kind: "fake", reason: "Essai", withdrawal: "refuse", points: "keep", pointsTo: [], ...over });
const idOf = (result: Awaited<ReturnType<typeof exclude>>) => {
  if ("refused" in result) throw new Error(result.refused);
  return result.id;
};

beforeAll(async () => {
  before = await getWalletSettings();
  await updatePaidSettings({
    paidOpen: true, paidRakeBps: 0, paidReturnSeconds: 30, paidQuickPrices: null, minStakePoints: 1, maxStakePoints: 100_000, updatedBy: "test",
  });
});
beforeEach(() => void (serverAnswers = true));
afterAll(() => withHistoryOpen(async () => {
  await updatePaidSettings({ ...before, updatedBy: before.updatedBy ?? "" });
  await db.update(walletSettings).set({ paidCurrencies: before.paidCurrencies, updatedBy: before.updatedBy, updatedAt: before.updatedAt });
  const mine = db.select({ id: wallets.id }).from(wallets).where(like(wallets.userId, `${RUN}%`));
  await db.delete(withdrawalRequests).where(like(withdrawalRequests.userId, `${RUN}%`));
  await db.delete(matchStakes).where(like(matchStakes.roomId, `${RUN}%`));
  await db.execute(sql`delete from admin_audit_log where details->>'roomId' like ${`${RUN}%`}`);
  await db.delete(walletTransactions).where(inArray(walletTransactions.walletId, mine));
  await db.delete(user).where(like(user.id, `${RUN}%`));
}));

test("excluded at once: signed out, blocked, its address refused, its withdrawal given up; twice is once", async () => {
  const one = await player(1000);
  await createWithdrawalRequest({ userId: one.id, points: 200, idempotencyKey: "w" });
  const both = await Promise.all([exclude(one), exclude(one)]);
  expect(new Set(both.map(idOf)).size).toBe(1);
  expect(await finishExclusion(idOf(both[0]))).toEqual([]);

  expect(await read(one)).toMatchObject({ banned: true, deletedAt: null });
  expect((await read(one)).excludedAt).not.toBeNull();
  expect(await db.$count(session, eq(session.userId, one.id))).toBe(0);
  expect(await db.$count(connections, eq(connections.userId, one.id))).toBe(1);
  expect(await blockedBy(` ${one.email.toUpperCase()}`)).toBe(one.id);
  expect(await balances(one)).toEqual([1000]);
  const [wallet] = await db.select().from(wallets).where(eq(wallets.id, one.wallet));
  expect(wallet).toMatchObject({ status: "frozen", frozenReason: "Compte exclu" });

  expect(await liftExclusion(one.id, "admin", "Erreur")).toBeNull();
  expect(await read(one)).toMatchObject({ banned: false, excludedAt: null });
  expect(await blockedBy(one.email)).toBeNull();
  // Free to come in, but the points wait for somebody to free them.
  expect((await db.select().from(wallets).where(eq(wallets.id, one.wallet)))[0].status).toBe("frozen");
  expect(await liftExclusion(one.id, "admin", "Encore")).toContain("pas exclu");
});

test("an administrator is never excluded", async () => {
  const one = await player();
  await db.update(user).set({ role: "admin" }).where(eq(user.id, one.id));
  expect(await exclude(one)).toHaveProperty("refused");
  expect((await read(one)).excludedAt).toBeNull();
});

test("the points go back to those who lost them, once, then the rest to the site when it is erased", async () => {
  const [bad, a, b] = [await player(100), await player(100), await player(100)];
  await match(bad, a, 40);
  await match(bad, b, 30);
  await match(b, bad, 10);
  const world = await total();
  expect(await balances(bad, a, b)).toEqual([160, 60, 80]);
  expect(Object.fromEntries((await getOwed(bad.id)).map(({ userId, amount }) => [userId, amount]))).toEqual({ [a.id]: 40, [b.id]: 30 });

  const id = idOf(await exclude(bad, { points: "players", pointsTo: [a.id] }));
  await Promise.all([finishExclusion(id), finishExclusion(id), finishExclusion(id)]);
  expect(await finishExclusion(id)).toEqual([]);
  expect(await balances(bad, a, b)).toEqual([120, 100, 80]);
  expect((await getOwed(bad.id)).map(({ userId }) => userId)).toEqual([b.id]);

  const erased = await Promise.all([1, 2].map(() => eraseExcluded({ userId: bad.id, adminId: "admin", pointsTo: [b.id] })));
  expect(erased.filter((answer) => answer === null)).toHaveLength(1);
  expect(await balances(bad, a, b)).toEqual([0, 100, 110]);
  expect(await total()).toBe(world);
  expect(await read(bad)).toMatchObject({ name: "Joueur supprimé" });
  expect((await read(bad)).deletedAt).not.toBeNull();
  // Its address stays refused, its connections are gone.
  expect(await blockedBy(bad.email)).toBe(bad.id);
  expect(await db.$count(connections, eq(connections.userId, bad.id))).toBe(0);
});

test("a server which does not answer, a match under way: nothing moves, and it is done later", async () => {
  const [bad, a] = [await player(100), await player(100)];
  await match(bad, a, 20);
  const end = await match(bad, a, 10, false);
  serverAnswers = false;
  const id = idOf(await exclude(bad, { points: "site" }));
  expect(await finishExclusion(id)).toHaveLength(1);
  expect((await read(bad)).excludedAt).not.toBeNull();
  expect(await eraseExcluded({ userId: bad.id, adminId: "admin", pointsTo: [] })).toContain("sorti de sa table");

  serverAnswers = true;
  expect((await finishExclusion(id))[0]).toContain("place payée");
  expect(await balances(bad)).toEqual([110]);
  await end();
  expect(await finishExclusion(id)).toEqual([]);
  expect(await balances(bad, a)).toEqual([0, 70]);
  expect(await db.$count(exclusions, and(eq(exclusions.userId, bad.id), isNull(exclusions.pointsDoneAt)))).toBe(0);
});

test("more to give back than it has: refused, and nothing moves", async () => {
  const [bad, a] = [await player(100), await player(100)];
  await match(bad, a, 50);
  await fund(bad.wallet, -120);
  idOf(await exclude(bad));
  expect(await eraseExcluded({ userId: bad.id, adminId: "admin", pointsTo: [a.id] })).not.toBeNull();
  // The seat first, then the points.
  const [{ id }] = await db.select().from(exclusions).where(eq(exclusions.userId, bad.id));
  await finishExclusion(id);
  expect(await eraseExcluded({ userId: bad.id, adminId: "admin", pointsTo: [a.id] })).toContain("30 points");
  expect(await balances(bad, a)).toEqual([30, 50]);
  expect((await read(bad)).deletedAt).toBeNull();
});
