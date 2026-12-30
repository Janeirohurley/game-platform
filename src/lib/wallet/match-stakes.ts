/**
 * Match stakes service — orchestration of staked games.
 */
import { and, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  matchResultsWaiting,
  matchStakeHolds,
  matchStakes,
} from "@/lib/db/schema/match-stakes";
import { walletTransactions } from "@/lib/db/schema/wallet";
import { sharePot } from "@/lib/games/stake";
import { postInternalMovementInTx } from "./engine";
import {
  payoutPosting,
  stakePosting,
  stakeRefundPosting,
} from "./ledger";
import { WalletError } from "./errors";
import { isPaidMatch, voidPaidMatch } from "./paid-matches";
import { ensureWallet } from "./wallet";
import type { GameId } from "@/lib/games/registry";

export interface MatchStakeOutcomes {
  userId: string;
  outcome: "win" | "loss" | "draw";
  /** Rank at the end; absent for someone who left, who gets nothing. */
  place?: number;
}

export interface StakePayout {
  userId: string;
  amountMinor: number;
}

/** No match lasts that long: its game server died without closing it. */
const FORGOTTEN_AFTER_MS = 12 * 60 * 60 * 1_000;

function computeRakeMinor(potMinor: number, rakeBps: number): number {
  if (rakeBps <= 0) return 0;
  const rake = Math.floor((potMinor * rakeBps) / 10000);
  return rake >= 0 ? rake : 0;
}

export async function createMatchStake(input: {
  roomId: string;
  gameId: GameId;
  currency: string;
  stakeMinor: number;
  rakeBps?: number;
}): Promise<typeof matchStakes.$inferSelect> {
  const inserted = await db
    .insert(matchStakes)
    .values({
      id: crypto.randomUUID(),
      roomId: input.roomId,
      gameId: input.gameId,
      currency: input.currency,
      stakeMinor: input.stakeMinor,
      rakeBps: Math.max(0, Math.min(10000, input.rakeBps ?? 0)),
      status: "open",
      potMinor: 0,
    })
    .onConflictDoNothing({ target: matchStakes.roomId })
    .returning();

  if (inserted[0]) return inserted[0];
  const existing = await db
    .select()
    .from(matchStakes)
    .where(eq(matchStakes.roomId, input.roomId))
    .limit(1);
  if (!existing[0]) {
    throw new WalletError("internal", "Unable to create match stake.");
  }
  return existing[0];
}
export async function getMatchStake(roomId: string) {
  const rows = await db
    .select()
    .from(matchStakes)
    .where(eq(matchStakes.roomId, roomId))
    .limit(1);
  return rows[0] ?? null;
}

/** The caller's view of a staked room: the match, plus their own seat. */
export async function getStakeStateForUser(roomId: string, userId: string) {
  const stake = await getMatchStake(roomId);
  if (!stake) return null;
  const hold = await db
    .select()
    .from(matchStakeHolds)
    .where(
      and(
        eq(matchStakeHolds.matchStakeId, stake.id),
        eq(matchStakeHolds.userId, userId),
      ),
    )
    .limit(1);
  return { stake, hold: hold[0] ?? null };
}

export async function holdStake(input: {
  userId: string;
  roomId: string;
  amountMinor: number;
  currency: string;
  idempotencyKey: string;
}): Promise<{ transactionId: string; duplicate: boolean }> {
  const walletId = (await ensureWallet(input.userId, input.currency)).id;

  return db.transaction(async (tx) => {
    const [stake] = await tx
      .select()
      .from(matchStakes)
      .where(eq(matchStakes.roomId, input.roomId))
      .limit(1)
      .for("update");
    if (!stake) {
      throw new WalletError("not_found", "Match stake not found for this room.");
    }
    // A paid match is entered through its table: the host has to agree.
    if (isPaidMatch(stake) || (stake.status !== "open" && stake.status !== "funded")) {
      throw new WalletError("invalid_state", "This match is running or settled.");
    }
    if (stake.stakeMinor !== input.amountMinor) {
      throw new WalletError("amount_mismatch", "Stake amount does not match the room stake.");
    }
    if (stake.currency !== input.currency) {
      throw new WalletError("currency_mismatch", "Currency mismatch for this stake.");
    }

    const [old] = await tx
      .select()
      .from(matchStakeHolds)
      .where(
        and(
          eq(matchStakeHolds.matchStakeId, stake.id),
          eq(matchStakeHolds.userId, input.userId),
        ),
      )
      .limit(1);
    if (old?.status === "held" && old.transactionId) {
      return { transactionId: old.transactionId, duplicate: true };
    }

    const { transaction } = await postInternalMovementInTx(tx, {
      type: "stake",
      walletId,
      currency: input.currency,
      posting: stakePosting({
        walletId,
        roomId: input.roomId,
        amountMinor: input.amountMinor,
      }),
      // Someone given their stake back pays again, not the first payment.
      idempotencyKey: `match:${stake.id}:hold:${input.userId}:${old?.transactionId ?? ""}`,
      metadata: { roomId: input.roomId, userId: input.userId },
    });
    const hold = { transactionId: transaction.id, status: "held" };
    await tx
      .insert(matchStakeHolds)
      .values({
        matchStakeId: stake.id,
        userId: input.userId,
        amountMinor: input.amountMinor,
        ...hold,
      })
      .onConflictDoUpdate({
        target: [matchStakeHolds.matchStakeId, matchStakeHolds.userId],
        set: hold,
      });
    await tx
      .update(matchStakes)
      .set({
        potMinor: sql`${matchStakes.potMinor} + ${input.amountMinor}`,
        status: "funded",
      })
      .where(eq(matchStakes.id, stake.id));
    return { transactionId: transaction.id, duplicate: false };
  });
}

export async function cancelHold(input: {
  userId: string;
  roomId: string;
  idempotencyKey: string;
  /** Only for the game server: a player must not take a running stake back. */
  whilePlaying?: boolean;
}): Promise<void> {
  const pre = await getMatchStake(input.roomId);
  if (!pre) throw new WalletError("not_found", "Match stake not found.");
  if (isPaidMatch(pre)) {
    throw new WalletError("invalid_state", "Leave the table to get the entry back.");
  }
  const walletId = (await ensureWallet(input.userId, pre.currency)).id;

  await db.transaction(async (tx) => {
    const locked = await tx
      .select()
      .from(matchStakes)
      .where(eq(matchStakes.roomId, input.roomId))
      .limit(1)
      .for("update");
    const stake = locked[0];
    if (!stake) throw new WalletError("not_found", "Match stake not found.");
    if (stake.status === "playing" && !input.whilePlaying) {
      throw new WalletError("invalid_state", "The match has started.");
    }

    const hold = (
      await tx
        .select()
        .from(matchStakeHolds)
        .where(
          and(
            eq(matchStakeHolds.matchStakeId, stake.id),
            eq(matchStakeHolds.userId, input.userId),
          ),
        )
        .limit(1)
    )[0];
    if (!hold || hold.status !== "held") return;

    await postInternalMovementInTx(tx, {
      type: "refund",
      walletId,
      currency: stake.currency,
      posting: stakeRefundPosting({
        walletId,
        roomId: input.roomId,
        amountMinor: hold.amountMinor,
      }),
      // One refund per payment, whatever key the caller sends twice.
      idempotencyKey: `match:cancel:${hold.transactionId}`,
      metadata: { roomId: input.roomId, userId: input.userId, reason: "cancel" },
    });

    await tx
      .update(matchStakeHolds)
      .set({ status: "released" })
      .where(
        and(
          eq(matchStakeHolds.matchStakeId, stake.id),
          eq(matchStakeHolds.userId, input.userId),
        ),
      );
    await tx
      .update(matchStakes)
      .set({ potMinor: Math.max(0, stake.potMinor - hold.amountMinor) })
      .where(eq(matchStakes.id, stake.id));
  });
}

export async function voidStakes(roomId: string): Promise<void> {
  const pre = await getMatchStake(roomId);
  if (!pre) return;
  if (isPaidMatch(pre)) {
    await voidPaidMatch(roomId, "outage");
    return;
  }
  const holdsPre = await db
    .select()
    .from(matchStakeHolds)
    .where(eq(matchStakeHolds.matchStakeId, pre.id));
  const walletIdByUser = new Map<string, string>();
  for (const h of holdsPre) {
    walletIdByUser.set(h.userId, (await ensureWallet(h.userId, pre.currency)).id);
  }

  await db.transaction(async (tx) => {
    const locked = await tx
      .select()
      .from(matchStakes)
      .where(eq(matchStakes.roomId, roomId))
      .limit(1)
      .for("update");
    const stake = locked[0];
    if (!stake) return;
    if (stake.status === "settled" || stake.status === "void") return;

    const holds = await tx
      .select()
      .from(matchStakeHolds)
      .where(eq(matchStakeHolds.matchStakeId, stake.id));

    for (const h of holds) {
      if (h.status !== "held") continue;
      const walletId = walletIdByUser.get(h.userId)!;
      await postInternalMovementInTx(tx, {
        type: "refund",
        walletId,
        currency: stake.currency,
        posting: stakeRefundPosting({
          walletId,
          roomId,
          amountMinor: h.amountMinor,
        }),
        idempotencyKey: `match:${stake.id}:void:${h.userId}`,
        metadata: { roomId, userId: h.userId, reason: "void" },
      });
    }

    await tx
      .update(matchStakeHolds)
      .set({ status: "released" })
      .where(eq(matchStakeHolds.matchStakeId, stake.id));
    await tx
      .update(matchStakes)
      .set({ status: "void", potMinor: 0, settledAt: new Date() })
      .where(eq(matchStakes.id, stake.id));
  });
}
/**
 * Gives back the stakes of matches that never ended (the game server crashed).
 * Checked when a player looks at their points: no scheduled job needed.
 */
export async function refundForgottenStakes(userId: string): Promise<void> {
  const longAgo = new Date(Date.now() - FORGOTTEN_AFTER_MS);
  const forgotten = await db
    .select({ roomId: matchStakes.roomId })
    .from(matchStakes)
    .innerJoin(matchStakeHolds, eq(matchStakeHolds.matchStakeId, matchStakes.id))
    .leftJoin(matchResultsWaiting, eq(matchResultsWaiting.roomId, matchStakes.roomId))
    .where(
      and(
        eq(matchStakeHolds.userId, userId),
        eq(matchStakeHolds.status, "held"),
        or(
          and(
            eq(matchStakes.status, "playing"),
            lt(matchStakes.startedAt, longAgo),
          ),
          // A paid table that never started.
          and(eq(matchStakes.status, "open"), lt(matchStakes.createdAt, longAgo)),
        ),
        // A result is written: it will be paid, not given back.
        isNull(matchResultsWaiting.roomId),
      ),
    );
  for (const { roomId } of forgotten) await voidStakes(roomId);
}

/**
 * Ends a staked match, once. The pot goes to the ranked players following the
 * percentages of the table; whoever left loses their stake. A stake the report
 * says nothing about is given back.
 */
export async function settleStakes(input: {
  roomId: string;
  outcomes: MatchStakeOutcomes[];
}): Promise<StakePayout[]> {
  const pre = await getMatchStake(input.roomId);
  if (!pre) return [];

  // One transaction: the settlement transition is guarded by a FOR UPDATE
  // lock on `match_stakes`, so concurrent reports (profile ingestion retries
  // included) can never both settle. Idempotency keys on each movement are
  // the second line of defence.
  await db.transaction(async (tx) => {
    const locked = await tx
      .select()
      .from(matchStakes)
      .where(eq(matchStakes.roomId, input.roomId))
      .limit(1)
      .for("update");
    const stake = locked[0];
    if (!stake) return;
    // Replay / already-final: nothing to do.
    if (stake.status === "settled" || stake.status === "void") return;

    const holds = (
      await tx
        .select()
        .from(matchStakeHolds)
        .where(eq(matchStakeHolds.matchStakeId, stake.id))
    ).filter((hold) => hold.status === "held");

    if (holds.length === 0) {
      await tx
        .update(matchStakes)
        .set({ status: "void", settledAt: new Date() })
        .where(eq(matchStakes.id, stake.id));
      return;
    }

    const reported = new Map(input.outcomes.map((o) => [o.userId, o]));
    const placeOf = (userId: string) => {
      const { outcome, place } = reported.get(userId) ?? {};
      return place ?? (outcome === "win" || outcome === "draw" ? 1 : undefined);
    };
    const inMatch = holds.filter((hold) => reported.has(hold.userId));
    const ranked = inMatch.filter((hold) => placeOf(hold.userId));
    // Everybody even, or nobody ranked: each one takes their stake back.
    const refunded =
      ranked.length === 0 ||
      inMatch.every(({ userId }) => reported.get(userId)?.outcome === "draw")
        ? holds
        : holds.filter((hold) => !reported.has(hold.userId));

    const move = async (
      hold: (typeof holds)[number],
      amountMinor: number,
      rakeMinor: number,
      kind: "refund" | "payout",
    ) => {
      const walletId = (await ensureWallet(hold.userId, stake.currency)).id;
      await postInternalMovementInTx(tx, {
        type: kind,
        walletId,
        currency: stake.currency,
        posting: payoutPosting({
          roomId: input.roomId,
          potMinor: amountMinor + rakeMinor,
          rakeMinor,
          payouts: [{ walletId, amountMinor }],
        }),
        idempotencyKey: `match:${stake.id}:end:${hold.userId}`,
        metadata: {
          roomId: input.roomId,
          userId: hold.userId,
          place: placeOf(hold.userId) ?? null,
        },
      });
    };
    const mark = (userId: string, status: "released" | "paid" | "forfeited") =>
      tx
        .update(matchStakeHolds)
        .set({ status })
        .where(
          and(
            eq(matchStakeHolds.matchStakeId, stake.id),
            eq(matchStakeHolds.userId, userId),
          ),
        );

    for (const hold of refunded) {
      await move(hold, hold.amountMinor, 0, "refund");
      await mark(hold.userId, "released");
    }

    let winnerUserId: string | null = null;
    if (refunded !== holds) {
      const pot = inMatch.reduce((sum, hold) => sum + hold.amountMinor, 0);
      let rake = computeRakeMinor(pot, stake.rakeBps);
      ranked.sort((a, b) => placeOf(a.userId)! - placeOf(b.userId)!);
      const shares = sharePot(
        pot - rake,
        stake.split,
        ranked.map((hold) => placeOf(hold.userId)!),
      );
      for (const hold of inMatch) {
        const share = shares[ranked.indexOf(hold)] ?? 0;
        if (share > 0) {
          // The rake leaves the pot with the first payout.
          await move(hold, share, rake, "payout");
          rake = 0;
        }
        await mark(hold.userId, share > 0 ? "paid" : "forfeited");
      }
      winnerUserId =
        input.outcomes.find(({ outcome }) => outcome === "win")?.userId ?? null;
    }

    await tx
      .update(matchStakes)
      .set({ status: "settled", settledAt: new Date(), winnerUserId })
      .where(eq(matchStakes.id, stake.id));
  });

  return payoutsOf(pre.id);
}

/** What each one got at the end, read back: right after a replay too. */
async function payoutsOf(stakeId: string): Promise<StakePayout[]> {
  const holds = await db
    .select({ userId: matchStakeHolds.userId })
    .from(matchStakeHolds)
    .where(eq(matchStakeHolds.matchStakeId, stakeId));
  if (holds.length === 0) return [];
  const users = new Map(
    holds.map(({ userId }) => [`match:${stakeId}:end:${userId}`, userId]),
  );
  const rows = await db
    .select({
      key: walletTransactions.idempotencyKey,
      amountMinor: walletTransactions.grossAmount,
    })
    .from(walletTransactions)
    .where(inArray(walletTransactions.idempotencyKey, [...users.keys()]));
  return rows.map(({ key, amountMinor }) => ({
    userId: users.get(key!)!,
    amountMinor,
  }));
}
