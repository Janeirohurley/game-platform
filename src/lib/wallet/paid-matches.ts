/**
 * Paid matches — every player pays when they sit down.
 *
 * Built on the tables, the escrow account and the engine of the older stakes.
 * What differs: one payment per SEAT (leaving and coming back pays again),
 * nothing moves when the match starts, and the terms are frozen when the
 * table opens. Such a match is recognised by its `returnSeconds`.
 *
 * Every function locks the match first, then its wallets in a stable order,
 * and changes the match and the points in one transaction. Only the game
 * server calls them, or an administrator.
 */
import { and, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { adminAuditLog } from "@/lib/db/schema/audit";
import { user } from "@/lib/db/schema/auth";
import {
  matchResultsWaiting,
  matchStakeHolds,
  matchStakes,
} from "@/lib/db/schema/match-stakes";
import { walletSettings } from "@/lib/db/schema/points";
import { wallets, walletTransactions } from "@/lib/db/schema/wallet";
import { sharePaidPot, siteShare, splitFits } from "@/lib/games/paid-share";
import type { GameId } from "@/lib/games/registry";
import { isSplit } from "@/lib/games/stake";
import { DEFAULT_WALLET_CURRENCY } from "./currencies";
import { postInternalMovementInTx, type DbTx } from "./engine";
import { WalletError, type WalletErrorCode } from "./errors";
import { payoutPosting, stakePosting, stakeRefundPosting } from "./ledger";
import type { MatchStakeOutcomes, StakePayout } from "./match-stakes";
import { getWalletSettings } from "./settings";
import { ensureWallet } from "./wallet";

/** Why an entry came back: the player reads it in their history. */
export type RefundReason = "left" | "closed" | "draw" | "outage" | "abandoned" | "admin";

/** Why someone may not pay, sent back to the table as `details.reason`. */
export type PaidRefusal =
  | "closed"
  | "price"
  | "split"
  | "account"
  | "other-match"
  | "started";

type Stake = typeof matchStakes.$inferSelect;
type Hold = typeof matchStakeHolds.$inferSelect;

/**
 * A room that opens, pays and vanishes between the moment the game server
 * lists its rooms and the moment we read that list must not be refunded.
 */
const SETTLING_IN_MS = 60_000;

const refuse = (reason: PaidRefusal, code: WalletErrorCode = "forbidden") =>
  new WalletError(code, "This paid match is refused.", { reason });

/** Is this match paid seat by seat? */
export const isPaidMatch = (stake: Pick<Stake, "returnSeconds">) =>
  stake.returnSeconds !== null;

const seatKey = (seatId: string) => `paid:seat:${seatId}`;
const backKey = (seatId: string) => `paid:seat:${seatId}:back`;
const endKey = (stakeId: string, userId: string) => `paid:${stakeId}:end:${userId}`;

async function lockMatch(tx: DbTx, roomId: string): Promise<Stake | undefined> {
  const [stake] = await tx
    .select()
    .from(matchStakes)
    .where(and(eq(matchStakes.roomId, roomId), isNotNull(matchStakes.returnSeconds)))
    .limit(1)
    .for("update");
  return stake;
}

const holdsOf = (tx: DbTx, stakeId: string): Promise<Hold[]> =>
  tx
    .select()
    .from(matchStakeHolds)
    .where(eq(matchStakeHolds.matchStakeId, stakeId))
    .orderBy(matchStakeHolds.userId);

const findMovement = async (tx: DbTx, key: string) =>
  (
    await tx
      .select({ id: walletTransactions.id })
      .from(walletTransactions)
      .where(eq(walletTransactions.idempotencyKey, key))
      .limit(1)
  )[0];

/** Locks the wallets of these players all at once, always in the same order. */
async function lockWallets(tx: DbTx, stake: Stake, userIds: string[]) {
  if (userIds.length === 0) return new Map<string, string>();
  const rows = await tx
    .select({ id: wallets.id, userId: wallets.userId })
    .from(wallets)
    .where(and(inArray(wallets.userId, userIds), eq(wallets.currency, stake.currency)))
    .orderBy(wallets.id)
    .for("update");
  return new Map(rows.map((row) => [row.userId, row.id]));
}

const updateHold = (tx: DbTx, hold: Hold, status: Hold["status"]) =>
  tx
    .update(matchStakeHolds)
    .set({ status })
    .where(
      and(
        eq(matchStakeHolds.matchStakeId, hold.matchStakeId),
        eq(matchStakeHolds.userId, hold.userId),
      ),
    );

/** What every movement of a match says about it, for the histories. */
const about = (stake: Stake, userId: string) => ({
  roomId: stake.roomId,
  stakeId: stake.id,
  gameId: stake.gameId,
  userId,
});

// ---------------------------------------------------------------------------
// Paying
// ---------------------------------------------------------------------------

interface Seat {
  userId: string;
  /** Drawn by the game server for this seat: the same one, one payment. */
  seatId: string;
}

async function pay(tx: DbTx, stake: Stake, seat: Seat, hostId: string) {
  const { userId, seatId } = seat;
  const walletId = (await lockWallets(tx, stake, [userId])).get(userId);
  if (!walletId) throw new WalletError("not_found", "Wallet not found.");

  const [account] = await tx
    .select({
      verified: user.emailVerified,
      banned: user.banned,
      banExpires: user.banExpires,
      isBot: user.isBot,
      deletionRequestedAt: user.deletionRequestedAt,
      deletedAt: user.deletedAt,
    })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  const banned =
    account?.banned && (!account.banExpires || account.banExpires > new Date());
  const leaving = account?.deletionRequestedAt || account?.deletedAt;
  if (!account?.verified || banned || leaving || account.isBot) throw refuse("account");

  // Under the lock of their wallet: two tables at once see each other.
  const [other] = await tx
    .select({ id: matchStakes.id })
    .from(matchStakeHolds)
    .innerJoin(matchStakes, eq(matchStakes.id, matchStakeHolds.matchStakeId))
    .where(
      and(
        eq(matchStakeHolds.userId, userId),
        eq(matchStakeHolds.status, "held"),
        inArray(matchStakes.status, ["open", "playing"]),
        isNotNull(matchStakes.returnSeconds),
        ne(matchStakes.id, stake.id),
      ),
    )
    .limit(1);
  if (other) throw refuse("other-match", "invalid_state");

  const { transaction } = await postInternalMovementInTx(tx, {
    type: "stake",
    walletId,
    currency: stake.currency,
    posting: stakePosting({
      walletId,
      roomId: stake.roomId,
      amountMinor: stake.stakeMinor,
    }),
    idempotencyKey: seatKey(seatId),
    metadata: { ...about(stake, userId), hostId },
  });
  const paid = { transactionId: transaction.id, status: "held", seatId };
  await tx
    .insert(matchStakeHolds)
    .values({
      matchStakeId: stake.id,
      userId,
      amountMinor: stake.stakeMinor,
      ...paid,
    })
    .onConflictDoUpdate({
      target: [matchStakeHolds.matchStakeId, matchStakeHolds.userId],
      set: paid,
    });
  await tx
    .update(matchStakes)
    .set({ potMinor: sql`${matchStakes.potMinor} + ${stake.stakeMinor}` })
    .where(eq(matchStakes.id, stake.id));
}

export interface PaidTerms {
  rakeBps: number;
  returnSeconds: number;
}

/** Opens a paid table: its terms are frozen, and whoever opens it pays. */
export async function openPaidMatch(input: {
  roomId: string;
  gameId: GameId;
  amount: number;
  split: number[];
  players: number;
  seat: Seat;
}): Promise<PaidTerms> {
  await getWalletSettings();
  const currency = DEFAULT_WALLET_CURRENCY;
  await ensureWallet(input.seat.userId, currency);

  return db.transaction(async (tx) => {
    // Shared lock: closing the paid matches waits for us, then sees this one.
    const [settings] = await tx.select().from(walletSettings).limit(1).for("share");

    const again = await lockMatch(tx, input.roomId);
    if (again) {
      const paid = await findMovement(tx, seatKey(input.seat.seatId));
      if (!paid || again.stakeMinor !== input.amount) {
        throw refuse("started", "invalid_state");
      }
      return { rakeBps: again.rakeBps, returnSeconds: again.returnSeconds! };
    }

    const { paidRakeBps: rakeBps, paidReturnSeconds: returnSeconds } = settings;
    if (!settings.paidOpen || rakeBps === null || returnSeconds === null) {
      throw refuse("closed");
    }
    if (
      !Number.isInteger(input.amount) ||
      input.amount < settings.minStakePoints ||
      input.amount > settings.maxStakePoints
    ) {
      throw refuse("price", "validation");
    }
    if (!isSplit(input.split, input.players) || !splitFits(input.split, input.players)) {
      throw refuse("split", "validation");
    }

    const [stake] = await tx
      .insert(matchStakes)
      .values({
        id: crypto.randomUUID(),
        roomId: input.roomId,
        gameId: input.gameId,
        currency,
        stakeMinor: input.amount,
        split: input.split,
        rakeBps,
        returnSeconds,
        status: "open",
      })
      .returning();
    await pay(tx, stake, input.seat, input.seat.userId);
    return { rakeBps, returnSeconds };
  });
}

/** The host said yes: the newcomer pays, or does not get the seat. */
export async function enterPaidMatch(input: {
  roomId: string;
  amount: number;
  seat: Seat;
  hostId: string;
}): Promise<void> {
  const { roomId, seat } = input;
  const [pre] = await db
    .select({ currency: matchStakes.currency })
    .from(matchStakes)
    .where(eq(matchStakes.roomId, roomId))
    .limit(1);
  if (!pre) throw new WalletError("not_found", "Match not found.");
  await ensureWallet(seat.userId, pre.currency);

  await db.transaction(async (tx) => {
    const stake = await lockMatch(tx, roomId);
    if (!stake) throw new WalletError("not_found", "Match not found.");
    if (stake.stakeMinor !== input.amount) throw refuse("price", "amount_mismatch");
    // The same message again: the same answer, even if it was given back since.
    if (await findMovement(tx, seatKey(seat.seatId))) return;
    if (stake.status !== "open") throw refuse("started", "invalid_state");

    const mine = (await holdsOf(tx, stake.id)).find(
      ({ userId, status }) => userId === seat.userId && status === "held",
    );
    // A refund got lost on the way: give the old seat back, then pay this one.
    if (mine) await giveBack(tx, stake, [mine], "left");
    await pay(tx, stake, seat, input.hostId);
  });
}

// ---------------------------------------------------------------------------
// Giving back
// ---------------------------------------------------------------------------

async function giveBack(
  tx: DbTx,
  stake: Stake,
  holds: Hold[],
  reason: RefundReason,
  walletIds?: Map<string, string>,
) {
  const owners = walletIds ?? (await lockWallets(tx, stake, holds.map((h) => h.userId)));
  for (const hold of holds) {
    const walletId = owners.get(hold.userId)!;
    await postInternalMovementInTx(tx, {
      type: "refund",
      walletId,
      currency: stake.currency,
      posting: stakeRefundPosting({
        walletId,
        roomId: stake.roomId,
        amountMinor: hold.amountMinor,
      }),
      idempotencyKey: backKey(hold.seatId!),
      metadata: { ...about(stake, hold.userId), reason },
    });
    await updateHold(tx, hold, "released");
  }
  if (stake.status === "open" && holds.length > 0) {
    const total = holds.reduce((sum, hold) => sum + hold.amountMinor, 0);
    await tx
      .update(matchStakes)
      .set({ potMinor: sql`${matchStakes.potMinor} - ${total}` })
      .where(eq(matchStakes.id, stake.id));
  }
}

/**
 * A seat empties. Before the start its entry comes back; after, it stays in
 * the pot and can no longer win. Says which.
 */
export async function leavePaidMatch(input: {
  roomId: string;
  seatId: string;
}): Promise<{ refunded: boolean }> {
  return db.transaction(async (tx) => {
    const stake = await lockMatch(tx, input.roomId);
    if (!stake) throw new WalletError("not_found", "Match not found.");
    const hold = (await holdsOf(tx, stake.id)).find((h) => h.seatId === input.seatId);
    if (hold?.status === "held") {
      if (stake.status === "open") {
        await giveBack(tx, stake, [hold], "left");
        return { refunded: true };
      }
      if (stake.status === "playing") await updateHold(tx, hold, "forfeited");
    }
    return { refunded: Boolean(await findMovement(tx, backKey(input.seatId))) };
  });
}

/** Gives every entry back, in one block. Never after a payout. */
export async function voidPaidMatch(
  roomId: string,
  reason: RefundReason,
): Promise<boolean> {
  return db.transaction(async (tx) => {
    const stake = await lockMatch(tx, roomId);
    if (!stake || (stake.status !== "open" && stake.status !== "playing")) return false;
    await voidLocked(tx, stake, reason);
    return true;
  });
}

async function voidLocked(tx: DbTx, stake: Stake, reason: RefundReason) {
  const holds = (await holdsOf(tx, stake.id)).filter((h) => h.status !== "released");
  // The pot is kept as it was: the escrow account says what is left of it.
  await giveBack(tx, { ...stake, status: "void" }, holds, reason);
  await tx
    .update(matchStakes)
    .set({ status: "void", settledAt: new Date(), payoutError: null })
    .where(eq(matchStakes.id, stake.id));
}

/** The paid matches close: every table still waiting gives its entries back. */
export async function closeWaitingPaidMatches(): Promise<number> {
  const waiting = await db
    .select({ roomId: matchStakes.roomId })
    .from(matchStakes)
    .where(and(eq(matchStakes.status, "open"), isNotNull(matchStakes.returnSeconds)));
  let closed = 0;
  for (const { roomId } of waiting) {
    closed += await db.transaction(async (tx) => {
      const stake = await lockMatch(tx, roomId);
      // Started in between: it goes to its end.
      if (stake?.status !== "open") return 0;
      await voidLocked(tx, stake, "closed");
      return 1;
    });
  }
  return closed;
}

// ---------------------------------------------------------------------------
// Playing, then the result
// ---------------------------------------------------------------------------

/** No point moves: from now on, leaving gives nothing back. */
export async function startPaidMatch(input: {
  roomId: string;
  seatIds: string[];
}): Promise<void> {
  await db.transaction(async (tx) => {
    const stake = await lockMatch(tx, input.roomId);
    if (!stake) throw new WalletError("not_found", "Match not found.");
    const paid = (await holdsOf(tx, stake.id)).filter((h) => h.status !== "released");
    const seated = new Set(input.seatIds);
    const missing = input.seatIds.some((id) => !paid.some((h) => h.seatId === id));
    if (missing || (stake.status !== "open" && stake.status !== "playing")) {
      throw refuse("started", "invalid_state");
    }
    if (stake.status === "playing") return;
    if (!splitFits(stake.split, seated.size)) throw refuse("split", "invalid_state");
    // Left at the very last moment, before the message reached us.
    await giveBack(tx, stake, paid.filter((h) => !seated.has(h.seatId!)), "left");
    await tx
      .update(matchStakes)
      .set({ status: "playing", startedAt: new Date() })
      .where(eq(matchStakes.id, stake.id));
  });
}

export interface PaidResult {
  /** It came after the entries were given back: nothing may count. */
  late: boolean;
  payouts: StakePayout[];
}

/**
 * Pays a finished match, once and in one block. The game server only says who
 * ended where; the amounts are ours. Undefined for a match that is not paid
 * seat by seat.
 */
export async function settlePaidMatch(input: {
  roomId: string;
  outcomes: MatchStakeOutcomes[];
}): Promise<PaidResult | undefined> {
  try {
    return await db.transaction((tx) => settle(tx, input));
  } catch (error) {
    // Seen at once in « À regarder », not lost in a console.
    await db
      .update(matchStakes)
      .set({ payoutError: error instanceof Error ? error.message.slice(0, 500) : "unknown" })
      .where(
        and(
          eq(matchStakes.roomId, input.roomId),
          inArray(matchStakes.status, ["open", "playing"]),
        ),
      )
      .catch(() => undefined);
    throw error;
  }
}

async function settle(
  tx: DbTx,
  { roomId, outcomes }: { roomId: string; outcomes: MatchStakeOutcomes[] },
): Promise<PaidResult | undefined> {
  const stake = await lockMatch(tx, roomId);
  if (!stake) return undefined;
  if (stake.status === "void") {
    await tx
      .insert(adminAuditLog)
      .values({
        id: `late:${stake.id}`,
        actorId: "site",
        actorEmail: "Le site",
        action: "paid.result.late",
        status: "ok",
        details: { stakeId: stake.id, roomId, gameId: stake.gameId },
      })
      .onConflictDoNothing();
    return { late: true, payouts: [] };
  }
  if (stake.status === "settled") {
    return { late: false, payouts: await receivedFrom(tx, stake) };
  }
  if (stake.status !== "playing") {
    throw new WalletError("invalid_state", "The match has not started.");
  }
  const holds = (await holdsOf(tx, stake.id)).filter((h) => h.status !== "released");

  const reported = new Map(outcomes.map((outcome) => [outcome.userId, outcome]));
  const placeOf = ({ outcome, place }: MatchStakeOutcomes) =>
    place ?? (outcome === "win" ? 1 : undefined);
  const paidBy = new Set(holds.map((hold) => hold.userId));
  if (outcomes.some((o) => o.outcome === "win" && !paidBy.has(o.userId))) {
    throw new WalletError("invalid_state", "The winner has not paid.");
  }

  const pot = holds.reduce((sum, hold) => sum + hold.amountMinor, 0);
  const walletIds = await lockWallets(tx, stake, [...paidBy]);
  const present = holds.filter((hold) => hold.status === "held");
  // Without a place, they were gone at the end.
  const drawn = present.filter((hold) => {
    const outcome = reported.get(hold.userId);
    return outcome?.outcome === "draw" && outcome.place !== undefined;
  });
  const ranked = present
    .flatMap((hold) => {
      const outcome = reported.get(hold.userId);
      const place = outcome && placeOf(outcome);
      return place ? [{ hold, place }] : [];
    })
    .sort((a, b) => a.place - b.place);

  const payout = (hold: Hold, amountMinor: number, rakeMinor: number, extra: object) => {
    const walletId = walletIds.get(hold.userId)!;
    return postInternalMovementInTx(tx, {
      type: "payout",
      walletId,
      currency: stake.currency,
      posting: payoutPosting({
        roomId,
        potMinor: amountMinor + rakeMinor,
        rakeMinor,
        payouts: [{ walletId, amountMinor }],
      }),
      idempotencyKey: endKey(stake.id, hold.userId),
      metadata: { ...about(stake, hold.userId), ...extra },
    });
  };

  let winnerUserId: string | null = null;
  const anyWinner = outcomes.some((o) => o.outcome === "win");
  if (!anyWinner && drawn.length > 0) {
    // Even: those still there take their entry back and share the others'.
    const left = pot - drawn.reduce((sum, hold) => sum + hold.amountMinor, 0);
    await giveBack(tx, { ...stake, status: "settled" }, drawn, "draw", walletIds);
    for (const [index, hold] of drawn.entries()) {
      const more =
        Math.floor(left / drawn.length) + (index < left % drawn.length ? 1 : 0);
      if (more > 0) await payout(hold, more, 0, { reason: "draw" });
    }
    for (const hold of holds) if (!drawn.includes(hold)) await updateHold(tx, hold, "forfeited");
  } else if (ranked.length === 0) {
    // Nobody was there at the end: the match does not count.
    await voidLocked(tx, stake, "abandoned");
    return { late: false, payouts: [] };
  } else {
    let rake = siteShare(pot, stake.rakeBps);
    const shares = sharePaidPot(
      pot - rake,
      stake.split,
      ranked.map(({ place }) => place),
    );
    for (const hold of holds) {
      const rank = ranked.findIndex((entry) => entry.hold === hold);
      if ((shares[rank] ?? 0) === 0) await updateHold(tx, hold, "forfeited");
    }
    for (const [index, { hold, place }] of ranked.entries()) {
      if (shares[index] === 0) continue;
      // The part of the site leaves the pot with the first gain.
      await payout(hold, shares[index], rake, { place, rakeMinor: rake });
      rake = 0;
      await updateHold(tx, hold, "paid");
    }
    winnerUserId = ranked[0].hold.userId;
  }

  await tx
    .update(matchStakes)
    .set({ status: "settled", settledAt: new Date(), winnerUserId, payoutError: null })
    .where(eq(matchStakes.id, stake.id));
  return { late: false, payouts: await receivedFrom(tx, stake) };
}

/** What each one received at the end, read back from the ledger's headers. */
async function receivedFrom(tx: DbTx, stake: Stake): Promise<StakePayout[]> {
  const keys = new Map(
    (await holdsOf(tx, stake.id)).flatMap(({ userId, seatId }) => [
      [endKey(stake.id, userId), userId],
      [backKey(seatId!), userId],
    ]),
  );
  const rows = await tx
    .select({
      key: walletTransactions.idempotencyKey,
      amount: walletTransactions.grossAmount,
      reason: sql<string | null>`${walletTransactions.metadata}->>'reason'`,
    })
    .from(walletTransactions)
    .where(inArray(walletTransactions.idempotencyKey, [...keys.keys()]));
  const received = new Map<string, number>();
  for (const { key, amount, reason } of rows) {
    // Someone who left before the start got their entry back then, not now.
    if (reason === "left") continue;
    const userId = keys.get(key!)!;
    received.set(userId, (received.get(userId) ?? 0) + amount);
  }
  return [...received].map(([userId, amountMinor]) => ({ userId, amountMinor }));
}

// ---------------------------------------------------------------------------
// The check, at the start of the game server then every minute
// ---------------------------------------------------------------------------

export interface LiveRoom {
  roomId: string;
  /** The seats this room believes paid. */
  seatIds: string[];
}

/**
 * Compares the open pots with the rooms really alive. A pot without a room
 * and without a written result is given back. No answer from the game server
 * means no call here: nothing is given back too early. Returns the rooms that
 * must close, because their entries are gone.
 */
export async function checkPaidMatches(rooms: LiveRoom[]): Promise<{ close: string[] }> {
  const before = new Date(Date.now() - SETTLING_IN_MS);
  const live = new Map(rooms.map((room) => [room.roomId, new Set(room.seatIds)]));
  const unfinished = await db
    .select({ stake: matchStakes, waiting: matchResultsWaiting.roomId })
    .from(matchStakes)
    .leftJoin(matchResultsWaiting, eq(matchResultsWaiting.roomId, matchStakes.roomId))
    .where(
      and(
        isNotNull(matchStakes.returnSeconds),
        inArray(matchStakes.status, ["open", "playing"]),
      ),
    );

  for (const { stake, waiting } of unfinished) {
    if (waiting) continue;
    const seated = live.get(stake.roomId);
    try {
      if (!seated) {
        if (stake.createdAt < before) await voidPaidMatch(stake.roomId, "outage");
      } else if (stake.status === "open") {
        // Left, but the message was lost.
        const holds = await db
          .select({ seatId: matchStakeHolds.seatId })
          .from(matchStakeHolds)
          .innerJoin(
            walletTransactions,
            eq(walletTransactions.id, matchStakeHolds.transactionId),
          )
          .where(
            and(
              eq(matchStakeHolds.matchStakeId, stake.id),
              eq(matchStakeHolds.status, "held"),
              sql`${walletTransactions.createdAt} < ${before.toISOString()}::timestamp`,
            ),
          );
        for (const { seatId } of holds) {
          if (seatId && !seated.has(seatId)) {
            await leavePaidMatch({ roomId: stake.roomId, seatId });
          }
        }
      }
    } catch (error) {
      // One stuck match must not hide the others.
      console.error("[paid-matches] check failed:", stake.roomId, error);
    }
  }

  if (live.size === 0) return { close: [] };
  const gone = await db
    .select({ roomId: matchStakes.roomId })
    .from(matchStakes)
    .where(
      and(
        inArray(matchStakes.roomId, [...live.keys()]),
        isNotNull(matchStakes.returnSeconds),
        eq(matchStakes.status, "void"),
      ),
    );
  return { close: gone.map(({ roomId }) => roomId) };
}
