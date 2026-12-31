import "server-only";

import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { adminAuditLog } from "@/lib/db/schema/audit";
import { connections } from "@/lib/db/schema/account-file";
import { user } from "@/lib/db/schema/auth";
import { matchResultsWaiting, matchStakeHolds, matchStakes } from "@/lib/db/schema/match-stakes";
import { profiles } from "@/lib/db/schema/profiles";
import { referrals } from "@/lib/db/schema/referrals";
import { ledgerEntries, wallets, walletTransactions } from "@/lib/db/schema/wallet";
import { startOfDay } from "./format";
import { pairKey, WATCH, watchMatches, type WatchedMatch } from "./paid-watch";
import type { Slice } from "./queries";
import { listActiveRealtimeRooms } from "./realtime-rooms";

const PAID = isNotNull(matchStakes.returnSeconds);
const LIVE = inArray(matchStakes.status, ["open", "playing"]);
const BACK = or(eq(matchStakes.status, "void"), and(eq(matchStakes.status, "settled"), isNull(matchStakes.winnerUserId)));

/** A connection which was allowed, from an address which says something: empty or local says nothing. */
export const KNOWN_PLACE = sql`(${connections.result} = 'in' and ${connections.ipAddress} <> ''
  and ${connections.ipAddress} not in ('127.0.0.1', '::1', '0000:0000:0000:0000:0000:0000:0000:0000', '0000:0000:0000:0000:0000:0000:0000:0001'))`;

/** Their rank among the paid matches: no number is stored. */
const number = sql<number>`(
  select count(*) from match_stakes n
  where n.return_seconds is not null
    and (n.created_at, n.id) <= ("match_stakes"."created_at", "match_stakes"."id")
)::int`;

const SUMMARY = {
  id: matchStakes.id,
  number,
  roomId: matchStakes.roomId,
  gameId: matchStakes.gameId,
  entry: matchStakes.stakeMinor,
  pot: matchStakes.potMinor,
  rakeBps: matchStakes.rakeBps,
  status: matchStakes.status,
  winnerUserId: matchStakes.winnerUserId,
  payoutError: matchStakes.payoutError,
  createdAt: matchStakes.createdAt,
  startedAt: matchStakes.startedAt,
  settledAt: matchStakes.settledAt,
  seats: sql<number>`(select count(*) from match_stake_holds h where h.match_stake_id = "match_stakes"."id")::int`,
};

type Row = { entry: number; pot: number; seats: number; status: string; winnerUserId: string | null };

const readable = <R extends Row>(row: R) => ({
  ...row,
  // An empty pot is a table everybody left: say how many had paid.
  players: row.pot > 0 ? row.pot / row.entry : row.status === "void" ? row.seats : 0,
  state:
    row.status === "open"
      ? ("waiting" as const)
      : row.status === "playing"
        ? ("playing" as const)
        : row.status === "void" || row.winnerUserId === null
          ? ("back" as const)
          : ("paid" as const),
});

export type PaidState = ReturnType<typeof readable>["state"];

export async function listPaidMatches({
  page,
  pageSize,
  state,
  ids,
}: Slice & { state?: "playing" | "back"; ids?: string[] }) {
  if (ids?.length === 0) return { rows: [], total: 0 };
  const where = and(PAID, state === "playing" ? LIVE : state === "back" ? BACK : undefined, ids && inArray(matchStakes.id, ids));
  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(matchStakes).where(where),
    db
      .select(SUMMARY)
      .from(matchStakes)
      .where(where)
      .orderBy(desc(matchStakes.createdAt), desc(matchStakes.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
  ]);
  return { rows: rows.map(readable), total };
}

/**
 * What is left in the pot of every paid match, read in the ledger, against
 * what should be. shortcut: reads the whole ledger of the pots, to be kept in
 * a column when there are hundreds of thousands of matches.
 */
async function readPots() {
  return db
    .select({
      id: matchStakes.id,
      live: sql<boolean>`${LIVE}`,
      left: sql<number>`coalesce(sum(${ledgerEntries.amountMinor}), 0)::float8`,
      due: sql<number>`(case when ${LIVE} then ${matchStakes.potMinor} else 0 end)::float8`,
    })
    .from(matchStakes)
    .leftJoin(ledgerEntries, eq(ledgerEntries.account, sql`'escrow:' || ${matchStakes.roomId}`))
    .where(PAID)
    .groupBy(matchStakes.id);
}

export async function getPaidFigures() {
  const today = startOfDay(0);
  const [pots, moved] = await Promise.all([
    readPots(),
    db
      .select({
        type: walletTransactions.type,
        total: sql<number>`sum(${walletTransactions.grossAmount})::float8`,
      })
      .from(walletTransactions)
      .where(
        and(
          gte(walletTransactions.createdAt, today),
          inArray(walletTransactions.type, ["payout", "refund"]),
          sql`${walletTransactions.idempotencyKey} like 'paid:%'`,
        ),
      )
      .groupBy(walletTransactions.type),
  ]);
  const movedToday = (type: string) => moved.find((row) => row.type === type)?.total ?? 0;
  const wrong = pots.filter(({ left, due }) => left !== due);
  return {
    inPots: pots.reduce((sum, pot) => sum + (pot.live ? pot.left : 0), 0),
    paid: movedToday("payout"),
    back: movedToday("refund"),
    /** Matches whose entries are not equal to what went out plus what is left. */
    wrong: wrong.map(({ id }) => id),
    gap: wrong.reduce((sum, { left, due }) => sum + Math.abs(left - due), 0),
  };
}

/** « À regarder », by match: money first, then habits of two players. */
export async function getPaidWatch(wrong: string[]): Promise<Map<string, string[]>> {
  const since = startOfDay(WATCH.days);
  const backMovement = sql`'paid:seat:' || ${matchStakeHolds.seatId} || ':back'`;
  const [stopped, late, played] = await Promise.all([
    db
      .select({ id: matchStakes.id, error: matchStakes.payoutError, waiting: matchResultsWaiting.roomId })
      .from(matchStakes)
      .leftJoin(matchResultsWaiting, eq(matchResultsWaiting.roomId, matchStakes.roomId))
      .where(and(PAID, LIVE, or(isNotNull(matchStakes.payoutError), isNotNull(matchResultsWaiting.roomId)))),
    db
      .select({ id: sql<string>`${adminAuditLog.details}->>'stakeId'` })
      .from(adminAuditLog)
      .where(eq(adminAuditLog.action, "paid.result.late")),
    db
      .select({
        id: matchStakes.id,
        startedAt: matchStakes.startedAt,
        endedAt: matchStakes.settledAt,
        userId: matchStakeHolds.userId,
        net: sql<number>`(
          select coalesce(sum(case when t.type = 'stake' then -t.gross_amount else t.gross_amount end), 0)
          from wallet_transactions t join wallets w on w.id = t.wallet_id
          where t.metadata->>'stakeId' = "match_stakes"."id" and w.user_id = "match_stake_holds"."user_id"
        )::float8`,
      })
      .from(matchStakes)
      .innerJoin(matchStakeHolds, eq(matchStakeHolds.matchStakeId, matchStakes.id))
      // Whoever left before the start did not play.
      .leftJoin(
        walletTransactions,
        and(eq(walletTransactions.idempotencyKey, backMovement), sql`${walletTransactions.metadata}->>'reason' = 'left'`),
      )
      .where(and(PAID, eq(matchStakes.status, "settled"), gte(matchStakes.createdAt, since), isNull(walletTransactions.id))),
  ]);

  const matches = new Map<string, WatchedMatch>();
  for (const { id, startedAt, endedAt, userId, net } of played) {
    if (!startedAt || !endedAt) continue;
    const match = matches.get(id) ?? { id, startedAt, endedAt, players: [] };
    match.players.push({ userId, net });
    matches.set(id, match);
  }
  const people = [...new Set(played.map(({ userId }) => userId))];
  const [invited, addresses] =
    people.length === 0
      ? [[], []]
      : await Promise.all([
          db.select({ a: referrals.inviterId, b: referrals.friendId }).from(referrals).where(inArray(referrals.friendId, people)),
          // The history of the connections: it outlives the sessions.
          db
            .selectDistinct({ userId: connections.userId, address: connections.ipAddress })
            .from(connections)
            .where(and(inArray(connections.userId, people), KNOWN_PLACE)),
        ]);
  const byAddress = Map.groupBy(addresses, ({ address }) => address);
  const network = new Set<string>();
  for (const same of byAddress.values()) {
    same.forEach(({ userId }, index) => same.slice(index + 1).forEach((other) => network.add(pairKey(userId, other.userId))));
  }

  const reasons = new Map<string, string[]>();
  const add = (id: string, reason: string) => reasons.set(id, [...(reasons.get(id) ?? []), reason]);
  wrong.forEach((id) => add(id, "La cagnotte n’est pas juste"));
  stopped.forEach(({ id, error }) => add(id, error ? "Le versement a raté" : "Résultat pas encore versé"));
  late.forEach(({ id }) => add(id, "Résultat arrivé après le remboursement"));
  const habits = watchMatches([...matches.values()], {
    referral: new Set(invited.map(({ a, b }) => pairKey(a, b))),
    network,
  });
  habits.forEach((found, id) => found.forEach((reason) => add(id, reason)));
  return reasons;
}

/** One paid match, every movement it made, and whether it is stuck. */
export async function getPaidMatch(id: string) {
  const [row] = await db.select(SUMMARY).from(matchStakes).where(and(PAID, eq(matchStakes.id, id))).limit(1);
  if (!row) return null;
  const [movements, [pot], rooms] = await Promise.all([
    db
      .select({
        id: walletTransactions.id,
        type: walletTransactions.type,
        amount: sql<number>`${walletTransactions.grossAmount}::float8`,
        at: walletTransactions.createdAt,
        metadata: walletTransactions.metadata,
        userId: wallets.userId,
        name: sql<string>`coalesce(${profiles.username}, ${user.name})`,
      })
      .from(walletTransactions)
      .innerJoin(wallets, eq(wallets.id, walletTransactions.walletId))
      .innerJoin(user, eq(user.id, wallets.userId))
      .leftJoin(profiles, eq(profiles.userId, user.id))
      .where(sql`${walletTransactions.metadata}->>'stakeId' = ${id}`)
      .orderBy(asc(walletTransactions.createdAt), asc(walletTransactions.id)),
    db
      .select({ left: sql<number>`coalesce(sum(${ledgerEntries.amountMinor}), 0)::float8` })
      .from(ledgerEntries)
      .where(eq(ledgerEntries.account, `escrow:${row.roomId}`)),
    row.status === "playing" ? listActiveRealtimeRooms() : null,
  ]);
  // The game server not answering is not a proof: its tables may be alive.
  const gone = rooms?.ok === true && !rooms.rooms.some(({ roomId }) => roomId === row.roomId);
  return {
    ...readable(row),
    movements,
    left: pot.left,
    stuck: row.status === "playing" && (row.payoutError !== null || gone),
  };
}
