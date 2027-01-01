import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, sql } from "drizzle-orm";

import { isAgent } from "@/lib/agents/agents";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { gameMatches, profiles } from "@/lib/db/schema/profiles";
import { referralCodes, referrals } from "@/lib/db/schema/referrals";
import { notify } from "@/lib/mails/notify";
import { lockSiteAccount, postInternalMovementInTx, type DbTx } from "@/lib/wallet/engine";
import { isWalletError, refuseOwn, WalletError } from "@/lib/wallet/errors";
import { fromSitePosting } from "@/lib/wallet/ledger";
import { POINTS_CURRENCY } from "@/lib/wallet/points-types";
import { ensureWallet } from "@/lib/wallet/wallet";
import { readCode } from "./invite-code";
import { friendProgress, MATCHES_NEEDED, type FriendMatch, type FriendProgress, type OpponentBlock } from "./rules";
import { getReferralSettings, isComplete, type CompleteSettings } from "./settings";
import type { FriendView, GuestView, InviterView } from "./view";

type Executor = DbTx | typeof db;
type Referral = typeof referrals.$inferSelect;

const isBanned = (row: { banned: boolean | null; banExpires: Date | null }) =>
  Boolean(row.banned) && (!row.banExpires || row.banExpires > new Date());

const outOfUse = (row?: { deletedAt: Date | null; excludedAt: Date | null }) => Boolean(row?.deletedAt ?? row?.excludedAt);

const ACCOUNT = {
  id: user.id,
  name: sql<string>`coalesce(${profiles.username}, ${user.name})`,
  image: user.image,
  confirmed: user.emailVerified,
  isBot: user.isBot,
  banned: user.banned,
  banExpires: user.banExpires,
  deletedAt: user.deletedAt,
  excludedAt: user.excludedAt,
  isPublic: profiles.isPublic,
};

async function accountsOf(executor: Executor, ids: string[]) {
  if (ids.length === 0) return new Map<string, never>();
  const rows = await executor
    .select(ACCOUNT)
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(inArray(user.id, ids));
  return new Map(rows.map((row) => [row.id, row]));
}

// ---------------------------------------------------------------------------
// Codes and links
// ---------------------------------------------------------------------------

/** The code of a player, made from the username the first time. */
export async function ensureCode(userId: string): Promise<string> {
  const find = () => db.select().from(referralCodes).where(eq(referralCodes.userId, userId));
  const [existing] = await find();
  if (existing) return existing.code;

  const name = (await accountsOf(db, [userId])).get(userId)?.name;
  const base = readCode(name) ?? `joueur_${userId.slice(0, 6)}`;
  for (let number = 1; number < 100; number++) {
    // Nothing comes back when the code is taken, or when another tab was faster.
    const [made] = await db
      .insert(referralCodes)
      .values({ userId, code: number === 1 ? base : `${base}${number}` })
      .onConflictDoNothing()
      .returning();
    const [row] = made ? [made] : await find();
    if (row) return row.code;
  }
  throw new Error("No free referral code");
}

/** Who owns a code: never a bot, a banned nor a deleted account. */
export async function findInviter(value: unknown) {
  const code = readCode(value);
  if (!code) return null;
  const [row] = await db
    .select({ id: referralCodes.userId })
    .from(referralCodes)
    .where(sql`lower(${referralCodes.code}) = ${code.toLowerCase()}`);
  const inviter = row && (await accountsOf(db, [row.id])).get(row.id);
  if (!inviter || inviter.isBot || inviter.deletedAt || isBanned(inviter) || (await isAgent(inviter.id))) return null;
  return inviter;
}

/**
 * Link an account that was JUST created: only the sign-up calls this. A wrong
 * code changes nothing, and nothing was promised while the referral is closed.
 */
export async function linkFriend(friend: { id: string; emailVerified: boolean }, code: unknown) {
  const { open } = await getReferralSettings();
  const inviter = open && (await findInviter(code));
  if (!inviter || inviter.id === friend.id) return false;
  const now = new Date();
  const linked = await db
    .insert(referrals)
    .values({
      id: crypto.randomUUID(),
      inviterId: inviter.id,
      friendId: friend.id,
      createdAt: now,
      confirmedAt: friend.emailVerified ? now : null,
    })
    .onConflictDoNothing({ target: referrals.friendId })
    .returning({ id: referrals.id });
  return linked.length > 0;
}

// ---------------------------------------------------------------------------
// The way of a friend, read from the matches of the game server
// ---------------------------------------------------------------------------

async function progressOf(executor: Executor, rows: Referral[]): Promise<Map<string, FriendProgress>> {
  if (rows.length === 0) return new Map();
  const matches = await executor
    .select()
    .from(gameMatches)
    .where(inArray(gameMatches.userId, rows.map(({ friendId }) => friendId)))
    .orderBy(asc(gameMatches.playedAt), asc(gameMatches.id));
  const opponentsOf = (match: (typeof matches)[number]) => (match.opponentIds as string[] | null) ?? [];

  const others = [...new Set(matches.flatMap(opponentsOf))];
  const accounts = await accountsOf(executor, others);
  const invited = others.length
    ? await executor
        .select({ inviterId: referrals.inviterId, friendId: referrals.friendId })
        .from(referrals)
        .where(inArray(referrals.friendId, others))
    : [];
  const inviterOf = new Map(invited.map(({ inviterId, friendId }) => [friendId, inviterId]));

  return new Map(
    rows.map(({ friendId, inviterId, createdAt }) => {
      const block = (id: string): OpponentBlock => {
        const account = accounts.get(id);
        if (!account) return "guest";
        if (account.isBot) return "bot";
        if (id === inviterId) return "inviter";
        if (inviterOf.get(id) === inviterId) return "invited";
        return isBanned(account) ? "banned" : null;
      };
      const played = matches
        .filter((match) => match.userId === friendId && match.playedAt >= createdAt)
        .map(
          (match): FriendMatch => ({
            id: match.id,
            leftEarly: match.leftEarly === true,
            opponents: opponentsOf(match).map((id) => ({ id, name: accounts.get(id)?.name ?? "Un visiteur", block: block(id) })),
          }),
        );
      return [friendId, friendProgress(played)];
    }),
  );
}

// ---------------------------------------------------------------------------
// Payment
// ---------------------------------------------------------------------------

async function settleOne(tx: DbTx, id: string) {
  const [referral] = await tx.select().from(referrals).where(eq(referrals.id, id)).for("update");
  // Finished while nothing could be paid: only a person may pay later.
  if (!referral || referral.qualifiedAt) return;

  const { inviterId, friendId } = referral;
  const accounts = await accountsOf(tx, [inviterId, friendId]);
  const friend = accounts.get(friendId);
  const inviter = accounts.get(inviterId);
  if (!friend?.confirmed || !inviter) return;
  const now = new Date();
  if (!referral.confirmedAt) await tx.update(referrals).set({ confirmedAt: now }).where(eq(referrals.id, id));
  // Excluded for ever: the friend must not wait for its inviter.
  if (isBanned(friend) || (isBanned(inviter) && !inviter.excludedAt)) return;

  const progress = (await progressOf(tx, [referral])).get(friendId);
  if (!progress || progress.counted.length < MATCHES_NEEDED) return;

  // Two friends may finish together: the limit is counted one at a time.
  await tx.select().from(referralCodes).where(eq(referralCodes.userId, inviterId)).for("update");
  const settings = await getReferralSettings(tx);
  await tx.update(referrals).set({ qualifiedAt: now }).where(eq(referrals.id, id));
  // Finished while closed, or while the budget is too low: it waits for an
  // administrator (decideReferral).
  if (!settings.open || !isComplete(settings)) return;
  try {
    await tx.transaction((inner) => pay(inner, referral, settings));
  } catch (error) {
    if (!isWalletError(error) || error.code !== "budget_low") throw error;
  }
}

/** The caller holds the locks of the referral and of the inviter's code. */
async function pay(tx: DbTx, { id, inviterId, friendId }: Referral, settings: CompleteSettings) {
  const [{ paid }] = await tx
    .select({ paid: count() })
    .from(referrals)
    .where(and(eq(referrals.inviterId, inviterId), gt(referrals.inviterAmount, 0)));
  const accounts = await accountsOf(tx, [inviterId, friendId]);
  // Nobody can use the points of a deleted or excluded account: the other one keeps the gift.
  const friendAmount = outOfUse(accounts.get(friendId)) ? 0 : settings.friendAmount;
  // The limit is the inviter's: the friend was promised a gift and receives it.
  const inside = settings.unlimited || paid < settings.maxPaid!;
  const inviterAmount = inside && !outOfUse(accounts.get(inviterId)) ? settings.inviterAmount : 0;
  const gifts = [];
  for (const [role, userId, amountMinor] of [
    ["parrain", inviterId, inviterAmount],
    ["ami", friendId, friendAmount],
  ] as const) {
    if (amountMinor > 0) gifts.push({ role, amountMinor, wallet: await ensureWallet(userId, POINTS_CURRENCY, tx) });
  }
  // Same order as every other movement: the site, then the wallets by id.
  if (gifts.length > 0) await lockSiteAccount(tx);
  gifts.sort((a, b) => (a.wallet.id < b.wallet.id ? -1 : 1));
  for (const { role, amountMinor, wallet } of gifts) {
    await postInternalMovementInTx(tx, {
      type: "adjustment",
      walletId: wallet.id,
      currency: POINTS_CURRENCY,
      posting: fromSitePosting({ walletId: wallet.id, amountMinor }),
      idempotencyKey: `referral:${id}:${role}`,
      metadata: { referralId: id, role, direction: "credit" },
    });
  }
  await tx
    .update(referrals)
    .set({ paidAt: new Date(), unit: "points", inviterAmount, friendAmount })
    .where(eq(referrals.id, id));
  for (const { amountMinor, wallet } of gifts) notify("referral.gift", wallet.userId, { points: amountMinor });
}

/** Finished while the referral was closed or the budget too low, and nobody decided yet. */
const undecided = and(isNotNull(referrals.qualifiedAt), isNull(referrals.paidAt));

export async function listUndecided() {
  const rows = await db.select().from(referrals).where(undecided).orderBy(asc(referrals.qualifiedAt));
  const accounts = await accountsOf(db, rows.flatMap(({ inviterId, friendId }) => [inviterId, friendId]));
  return rows.map(({ id, inviterId, friendId, qualifiedAt }) => ({
    id,
    friend: accounts.get(friendId)?.name ?? "Un joueur",
    inviter: accounts.get(inviterId)?.name ?? "Un joueur",
    at: qualifiedAt!,
  }));
}

/** The administrator decides, once: today's gifts, or nothing (written as zeros). */
export async function decideReferral(id: string, give: boolean, adminId: string) {
  return db.transaction(async (tx) => {
    const [referral] = await tx.select().from(referrals).where(and(eq(referrals.id, id), undecided)).for("update");
    if (!referral) throw new WalletError("invalid_state", "Referral already decided.");
    const { inviterId, friendId } = referral;
    const accounts = await accountsOf(tx, [inviterId, friendId]);
    const people = { friendId, friend: accounts.get(friendId)?.name, inviter: accounts.get(inviterId)?.name };
    if (!give) {
      await tx
        .update(referrals)
        .set({ paidAt: new Date(), unit: "points", inviterAmount: 0, friendAmount: 0 })
        .where(eq(referrals.id, id));
      for (const userId of [inviterId, friendId]) notify("referral.none", userId);
      return people;
    }
    for (const userId of [inviterId, friendId]) refuseOwn(adminId, userId);
    await tx.select().from(referralCodes).where(eq(referralCodes.userId, inviterId)).for("update");
    const settings = await getReferralSettings(tx);
    if (!isComplete(settings)) throw new WalletError("validation", "The gifts are not chosen.");
    if ([inviterId, friendId].some((user) => isBanned(accounts.get(user)!) && !(user === inviterId && accounts.get(user)!.excludedAt))) {
      throw new WalletError("forbidden", "One of the two accounts is banned.");
    }
    await pay(tx, referral, settings);
    return people;
  });
}

/**
 * Pay the referrals that these friends just finished, both sides or none.
 * Called at the end of a match and when an address is confirmed. A payment
 * that fails is undone alone (savepoint): the match itself must stay counted,
 * and the next match tries again.
 */
export async function settleReferrals(executor: Executor, friendIds: string[]) {
  if (friendIds.length === 0) return;
  const open = await executor
    .select({ id: referrals.id })
    .from(referrals)
    .where(and(inArray(referrals.friendId, friendIds), isNull(referrals.qualifiedAt)))
    .orderBy(asc(referrals.id));
  for (const { id } of open) {
    try {
      await executor.transaction((tx) => settleOne(tx, id));
    } catch (error) {
      console.error(`[referral] ${id} could not be paid:`, error);
    }
  }
}

// ---------------------------------------------------------------------------
// Screens
// ---------------------------------------------------------------------------

/** While it is closed, only an administrator sees the referral. An agent never does. */
export async function referralFor(viewer: { id?: string; role?: string | null }) {
  if (viewer.id && (await isAgent(viewer.id))) return null;
  const settings = await getReferralSettings();
  return settings.open || viewer.role === "admin" ? settings : null;
}

/** Settled with nothing for this one (limit, refusal): « none ». */
const stateOf = ({ paidAt, qualifiedAt }: Referral, amount: number | null): GuestView["state"] =>
  paidAt ? (amount ? "paid" : "none") : qualifiedAt ? "unpaid" : "waiting";

export async function getInviterView(
  userId: string,
  settings: { inviterAmount: number | null; friendAmount: number | null },
): Promise<InviterView> {
  const code = await ensureCode(userId);
  const rows = await db
    .select()
    .from(referrals)
    .where(eq(referrals.inviterId, userId))
    .orderBy(desc(referrals.createdAt));
  const accounts = await accountsOf(db, rows.map(({ friendId }) => friendId));
  const progress = await progressOf(db, rows.filter(({ qualifiedAt }) => !qualifiedAt));

  return {
    code,
    url: new URL(`/invite/${code.toLowerCase()}`, process.env.BETTER_AUTH_URL ?? "http://localhost:3000").toString(),
    inviterAmount: settings.inviterAmount,
    friendAmount: settings.friendAmount,
    guests: rows.map((row) => {
      const account = accounts.get(row.friendId);
      return {
        id: row.id,
        name: account?.name || "Nouveau joueur",
        image: account?.image ?? null,
        confirmed: account?.confirmed ?? false,
        done: row.qualifiedAt ? MATCHES_NEEDED : (progress.get(row.friendId)?.counted.length ?? 0),
        state: stateOf(row, row.inviterAmount),
        received: row.inviterAmount || null,
      };
    }),
  };
}

export async function getFriendView(
  userId: string,
  settings: { friendAmount: number | null },
): Promise<FriendView | null> {
  const [row] = await db.select().from(referrals).where(eq(referrals.friendId, userId));
  if (!row) return null;
  const accounts = await accountsOf(db, [row.inviterId, userId]);
  const progress = (await progressOf(db, [row])).get(userId)!;
  return {
    inviter: accounts.get(row.inviterId)!.name,
    amount: row.paidAt ? row.friendAmount : settings.friendAmount,
    confirmed: accounts.get(userId)!.confirmed,
    state: stateOf(row, row.friendAmount),
    counted: progress.counted.map(({ opponent }) => opponent),
    refused: progress.refused.map(({ matchId, opponent, reason }) => ({ id: matchId, opponent, reason })),
  };
}

/** Does this player have a gift on the way? For the menu. */
export async function hasGift(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: referrals.id })
    .from(referrals)
    .where(and(eq(referrals.friendId, userId), isNull(referrals.paidAt)));
  return Boolean(row);
}
