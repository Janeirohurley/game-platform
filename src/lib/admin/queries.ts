/**
 * Admin queries — the database access layer for the /admin control plane.
 *
 * Server-only, same discipline as `lib/profile/queries.ts`: imported by
 * admin server components/actions only, never reachable from a client
 * bundle. Every admin feature adds its query here instead of querying
 * from a component.
 *
 * Two rules everywhere: a match is ONE room (`game_matches` has a line per
 * player), and robots are never counted as people.
 */

import {
  and,
  asc,
  count,
  countDistinct,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { adminAuditLog } from "@/lib/db/schema/audit";
import { gameMatches, gameStats, profiles } from "@/lib/db/schema/profiles";
import { ledgerEntries, wallets } from "@/lib/db/schema/wallet";
import { GAMES } from "@/lib/games/registry";
import { ratingChange } from "@/lib/profile/progression";
import { POINTS_CURRENCY } from "@/lib/wallet/points-types";
import {
  dailySeries,
  groupMatches,
  startOfDay,
  ZONE_HOURS,
  type DayCount,
  type Match,
  type Period,
} from "./format";

/** Contains the text, whatever the case; « _ » and « % » are only letters. */
export const contains = (column: AnyColumn, text: string) =>
  ilike(column, `%${text.replace(/[\\%_]/g, "\\$&")}%`);

export interface Slice {
  page: number;
  pageSize: number;
}

/** What an export takes at most, in one file. */
export const EVERYTHING: Slice = { page: 1, pageSize: 50_000 };

const slice = ({ page, pageSize }: Slice) => ({
  limit: pageSize,
  offset: (page - 1) * pageSize,
});

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export interface AdminActivity {
  players: number;
  newPlayers: number;
  robots: number;
  /** Players who finished at least one match. */
  activePlayers: number;
  matches: number;
  matchesBefore: number;
  days: DayCount[];
}

/** Everything the dashboard counts over 7, 30 or 90 days, compared with the same time before. */
export async function getActivity(days: Period): Promise<AdminActivity> {
  const since = startOfDay(days - 1);
  const before = startOfDay(2 * days - 1);

  // One read after the other: see the note in admin/page.tsx.
  const [accounts] = await db
    .select({
      players: sql<number>`(count(*) filter (where not ${user.isBot}))::int`,
      robots: sql<number>`(count(*) filter (where ${user.isBot}))::int`,
      newPlayers: sql<number>`(count(*) filter (where not ${user.isBot} and ${gte(user.createdAt, since)}))::int`,
    })
    .from(user)
    .where(isNull(user.deletedAt));

  const [active] = await db
    .select({ value: countDistinct(gameMatches.userId) })
    .from(gameMatches)
    .innerJoin(user, eq(user.id, gameMatches.userId))
    .where(and(gte(gameMatches.playedAt, since), eq(user.isBot, false)));

  // A table counts once, on the day of its last line.
  const rooms = db
    .select({ at: sql<Date>`max(${gameMatches.playedAt})`.as("at") })
    .from(gameMatches)
    .where(gte(gameMatches.playedAt, before))
    .groupBy(gameMatches.roomId)
    .as("rooms");
  const day = sql<string>`to_char(${rooms.at} + ${sql.raw(`interval '${ZONE_HOURS} hours'`)}, 'YYYY-MM-DD')`;
  const perDay = await db.select({ day, matches: count() }).from(rooms).groupBy(sql`1`);

  const counts = new Map(perDay.map((row) => [row.day, row.matches]));
  const series = dailySeries(counts, days);
  const matches = series.reduce((sum, entry) => sum + entry.count, 0);
  return {
    ...accounts,
    activePlayers: active.value,
    matches,
    matchesBefore: perDay.reduce((sum, row) => sum + row.matches, 0) - matches,
    days: series,
  };
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

/** « leaving »: they wait to be deleted. */
export const USER_FILTERS = ["all", "players", "robots", "admins", "banned", "leaving"] as const;
export type UserFilter = (typeof USER_FILTERS)[number];

const bannedNow = () =>
  and(eq(user.banned, true), or(isNull(user.banExpires), gt(user.banExpires, new Date())));

const userFilter = (filter: UserFilter): SQL | undefined =>
  ({
    all: undefined,
    players: eq(user.isBot, false),
    robots: eq(user.isBot, true),
    admins: eq(user.role, "admin"),
    banned: bannedNow(),
    leaving: isNotNull(user.deletionRequestedAt),
  })[filter];

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  image: string | null;
  isBot: boolean;
  role: string | null;
  emailVerified: boolean;
  banned: boolean | null;
  banReason: string | null;
  banExpires: Date | null;
  /** Public gamer tag; null when the account has no profile yet. */
  gamerTag: string | null;
  lastPlayedAt: Date | null;
  createdAt: Date;
  /** Null unless the account waits to be deleted. */
  deletionRequestedAt: Date | null;
  balanceMinor: number;
}

/** The live balance of the account on the line, summed from the ledger. */
const BALANCE = sql<number>`(
  select coalesce(sum(${ledgerEntries.amountMinor}), 0)::float8
  from ${ledgerEntries} join ${wallets} on ${wallets.id} = ${ledgerEntries.walletId}
  where ${wallets.userId} = ${user.id} and ${wallets.currency} = ${POINTS_CURRENCY}
)`;

const userSearch = (search: string) =>
  search
    ? or(
        contains(user.name, search),
        contains(profiles.username, search),
        // The address of a robot is made up: nobody can find it by it.
        and(eq(user.isBot, false), contains(user.email, search)),
      )
    : undefined;

/** One page of accounts, newest first (the ones to delete: the first asked first), and how many behind each filter. */
export async function listUsers(options: Slice & { search: string; filter: UserFilter }) {
  const found = and(isNull(user.deletedAt), userSearch(options.search));
  const number = (filter: UserFilter) =>
    sql<number>`(count(*) filter (where ${userFilter(filter) ?? sql`true`}))::int`;

  const [counts] = await db
    .select({
      all: number("all"),
      players: number("players"),
      robots: number("robots"),
      admins: number("admins"),
      banned: number("banned"),
      leaving: number("leaving"),
    })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(found);

  const rows: AdminUserRow[] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
      isBot: user.isBot,
      role: user.role,
      emailVerified: user.emailVerified,
      banned: user.banned,
      banReason: user.banReason,
      banExpires: user.banExpires,
      gamerTag: profiles.username,
      lastPlayedAt: profiles.lastPlayedAt,
      createdAt: user.createdAt,
      deletionRequestedAt: user.deletionRequestedAt,
      balanceMinor: BALANCE,
    })
    .from(user)
    // LEFT JOIN: an account without a gamer profile is a normal row.
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(and(found, userFilter(options.filter)))
    .orderBy(
      ...(options.filter === "leaving" ? [asc(user.deletionRequestedAt)] : [user.isBot, desc(user.createdAt)]),
      user.id,
    )
    .limit(slice(options).limit)
    .offset(slice(options).offset);

  return { rows, counts, total: counts[options.filter] };
}

// ---------------------------------------------------------------------------
// Players — someone with a profile row, joined back to the account.
// ---------------------------------------------------------------------------

const GAMER = {
  userId: profiles.userId,
  username: profiles.username,
  displayName: profiles.displayName,
  accountName: user.name,
  accountEmail: user.email,
  image: user.image,
  isBot: user.isBot,
  role: user.role,
  emailVerified: user.emailVerified,
  level: profiles.level,
  xp: profiles.xp,
  rating: profiles.rating,
  gamesPlayed: profiles.gamesPlayed,
  wins: profiles.wins,
  losses: profiles.losses,
  draws: profiles.draws,
  /** Lifetime seconds across every game. */
  totalPlaySeconds: profiles.totalPlaySeconds,
  isPublic: profiles.isPublic,
  lastPlayedAt: profiles.lastPlayedAt,
  createdAt: profiles.createdAt,
  // The ban lives on the ACCOUNT (admin plugin), not on the profile.
  banned: user.banned,
  banReason: user.banReason,
  banExpires: user.banExpires,
  deletionRequestedAt: user.deletionRequestedAt,
};

const readGamers = () =>
  db.select(GAMER).from(profiles).innerJoin(user, eq(profiles.userId, user.id));

export type AdminGamerRow = Awaited<ReturnType<typeof readGamers>>[number];

/** One page of players, most recently ACTIVE first; the ones who never played come last. */
export async function listGamers(options: Slice & { search: string; robots: boolean }) {
  const { search } = options;
  const found = search
    ? or(userSearch(search), contains(profiles.displayName, search))
    : undefined;

  const [counts] = await db
    .select({
      players: sql<number>`(count(*) filter (where not ${user.isBot}))::int`,
      robots: sql<number>`(count(*) filter (where ${user.isBot}))::int`,
    })
    .from(profiles)
    .innerJoin(user, eq(profiles.userId, user.id))
    .where(found);

  const rows = await readGamers()
    .where(and(found, eq(user.isBot, options.robots)))
    .orderBy(sql`${profiles.lastPlayedAt} desc nulls last`, desc(profiles.createdAt), profiles.userId)
    .limit(slice(options).limit)
    .offset(slice(options).offset);

  return { rows, counts, total: options.robots ? counts.robots : counts.players };
}

// ---------------------------------------------------------------------------
// Matches — every query answers one row per table.
// ---------------------------------------------------------------------------

const MATCH_LINE = {
  roomId: gameMatches.roomId,
  gameId: gameMatches.gameId,
  userId: gameMatches.userId,
  name: user.name,
  tag: profiles.username,
  image: user.image,
  isBot: user.isBot,
  outcome: sql<"win" | "loss" | "draw">`${gameMatches.outcome}`,
  ratingBefore: gameMatches.ratingBefore,
  ratingAfter: gameMatches.ratingAfter,
  xpEarned: gameMatches.xpEarned,
  durationSeconds: gameMatches.durationSeconds,
  playerCount: gameMatches.playerCount,
  playedAt: gameMatches.playedAt,
};

/** The lines of these tables, the last played first. */
export async function readMatches(roomIds: string[]) {
  if (roomIds.length === 0) return [];
  const lines = await db
    .select(MATCH_LINE)
    .from(gameMatches)
    .innerJoin(user, eq(gameMatches.userId, user.id))
    .leftJoin(profiles, eq(gameMatches.userId, profiles.userId))
    .where(inArray(gameMatches.roomId, roomIds))
    .orderBy(desc(gameMatches.playedAt), gameMatches.seat);
  const matches = groupMatches(
    lines.map((line) => ({
      ...line,
      /** The name to show: the tag, else the name of the account. */
      name: line.tag ?? line.name,
      ratingChange: ratingChange(line),
    })),
  );
  const order = new Map(roomIds.map((id, index) => [id, index]));
  return matches.sort((a, b) => order.get(a.roomId)! - order.get(b.roomId)!);
}

export type AdminMatch = Awaited<ReturnType<typeof readMatches>>[number];
export type AdminMatchPlayer = AdminMatch extends Match<infer Line> ? Line : never;

export interface MatchFilters {
  search: string;
  /** Registry game id (validated by the caller). */
  game?: string;
  /** With a search: what the player found did in the match. */
  outcome?: "win" | "loss" | "draw";
  /** Today and the days before it. */
  days?: number;
}

export async function listMatches(options: Slice & MatchFilters) {
  const { search, game, outcome, days } = options;
  const where = and(
    search ? or(contains(user.name, search), contains(profiles.username, search)) : undefined,
    game ? eq(gameMatches.gameId, game) : undefined,
    outcome ? eq(gameMatches.outcome, outcome) : undefined,
    days ? gte(gameMatches.playedAt, startOfDay(days - 1)) : undefined,
  );

  const [{ total }] = await db
    .select({ total: countDistinct(gameMatches.roomId) })
    .from(gameMatches)
    .innerJoin(user, eq(gameMatches.userId, user.id))
    .leftJoin(profiles, eq(gameMatches.userId, profiles.userId))
    .where(where);

  const rooms = await db
    .select({ id: gameMatches.roomId })
    .from(gameMatches)
    .innerJoin(user, eq(gameMatches.userId, user.id))
    .leftJoin(profiles, eq(gameMatches.userId, profiles.userId))
    .where(where)
    .groupBy(gameMatches.roomId)
    .orderBy(desc(sql`max(${gameMatches.playedAt})`), gameMatches.roomId)
    .limit(slice(options).limit)
    .offset(slice(options).offset);

  return { rows: await readMatches(rooms.map((room) => room.id)), total };
}

// ---------------------------------------------------------------------------
// Player sheet — the same server-owned numbers as the profile page.
// ---------------------------------------------------------------------------

export async function getGamerDetail(username: string) {
  const [gamer] = await readGamers().where(eq(profiles.username, username)).limit(1);
  if (!gamer) return null;

  const perGame = await db
    .select()
    .from(gameStats)
    .where(eq(gameStats.userId, gamer.userId))
    .orderBy(desc(gameStats.gamesPlayed));

  const rooms = await db
    .select({ id: gameMatches.roomId })
    .from(gameMatches)
    .where(eq(gameMatches.userId, gamer.userId))
    .orderBy(desc(gameMatches.playedAt))
    .limit(8);

  return { gamer, perGame, recentMatches: await readMatches(rooms.map((room) => room.id)) };
}

// ---------------------------------------------------------------------------
// Games overview — the registry IS the catalogue (no games table by design):
// the games nobody played show zeros instead of disappearing.
// ---------------------------------------------------------------------------

export async function getGamesOverview() {
  const stats = await db
    .select({
      gameId: gameStats.gameId,
      players: countDistinct(gameStats.userId),
      avgRating: sql<number | null>`avg(${gameStats.rating})::float8`,
    })
    .from(gameStats)
    .innerJoin(user, eq(user.id, gameStats.userId))
    .where(eq(user.isBot, false))
    .groupBy(gameStats.gameId);

  const rooms = db
    .select({
      gameId: gameMatches.gameId,
      seconds: sql<number>`max(${gameMatches.durationSeconds})`.as("seconds"),
      at: sql<Date>`max(${gameMatches.playedAt})`.as("at"),
    })
    .from(gameMatches)
    .groupBy(gameMatches.gameId, gameMatches.roomId)
    .as("rooms");
  const matches = await db
    .select({
      gameId: rooms.gameId,
      matches: count(),
      seconds: sql<number>`sum(${rooms.seconds})::int`,
      lastPlayedAt: sql<Date>`max(${rooms.at})`.mapWith(gameMatches.playedAt),
    })
    .from(rooms)
    .groupBy(rooms.gameId);

  return GAMES.map((game) => {
    const stat = stats.find((row) => row.gameId === game.id);
    const played = matches.find((row) => row.gameId === game.id);
    return {
      game,
      players: stat?.players ?? 0,
      avgRating: stat?.avgRating ?? null,
      matches: played?.matches ?? 0,
      seconds: played?.seconds ?? 0,
      lastPlayedAt: played?.lastPlayedAt ?? null,
    };
  });
}

export type AdminGameRow = Awaited<ReturnType<typeof getGamesOverview>>[number];

// ---------------------------------------------------------------------------
// Journal — every admin action attempt, newest first. The rows carry copies of
// the addresses, so they outlive the accounts; the names are read when they
// still exist.
// ---------------------------------------------------------------------------

export async function listAuditLog(
  options: Slice & {
    search: string;
    /** Only this action (e.g. `ban`). */
    action?: string;
    /** Only this administrator. */
    actorId?: string;
    /** Only what was done to this account (user.id). */
    targetUserId?: string;
  },
) {
  const actor = alias(user, "actor");
  const target = alias(user, "target");
  const { search, action, actorId, targetUserId } = options;
  const where = and(
    action ? eq(adminAuditLog.action, action) : undefined,
    actorId ? eq(adminAuditLog.actorId, actorId) : undefined,
    targetUserId ? eq(adminAuditLog.targetUserId, targetUserId) : undefined,
    search
      ? or(
          contains(adminAuditLog.targetEmail, search),
          contains(adminAuditLog.targetGamerTag, search),
          contains(target.name, search),
          contains(profiles.username, search),
        )
      : undefined,
  );

  const [{ total }] = await db
    .select({ total: count() })
    .from(adminAuditLog)
    .leftJoin(target, eq(target.id, adminAuditLog.targetUserId))
    .leftJoin(profiles, eq(profiles.userId, adminAuditLog.targetUserId))
    .where(where);

  const rows = await db
    .select({
      id: adminAuditLog.id,
      action: adminAuditLog.action,
      actorEmail: adminAuditLog.actorEmail,
      actorName: actor.name,
      targetUserId: adminAuditLog.targetUserId,
      targetEmail: adminAuditLog.targetEmail,
      targetGamerTag: adminAuditLog.targetGamerTag,
      targetTag: profiles.username,
      targetName: target.name,
      status: adminAuditLog.status,
      errorMessage: adminAuditLog.errorMessage,
      details: adminAuditLog.details,
      createdAt: adminAuditLog.createdAt,
    })
    .from(adminAuditLog)
    .leftJoin(actor, eq(actor.id, adminAuditLog.actorId))
    .leftJoin(target, eq(target.id, adminAuditLog.targetUserId))
    .leftJoin(profiles, eq(profiles.userId, adminAuditLog.targetUserId))
    .where(where)
    .orderBy(desc(adminAuditLog.createdAt), adminAuditLog.id)
    .limit(slice(options).limit)
    .offset(slice(options).offset);

  return {
    total,
    rows: rows.map((row) => ({
      ...row,
      details: (row.details ?? {}) as Record<string, unknown>,
    })),
  };
}

export type AdminAuditRow = Awaited<ReturnType<typeof listAuditLog>>["rows"][number];

/** The administrators who already did something, for the filter of the journal. */
export async function listAuditActors() {
  const rows = await db
    .selectDistinct({ id: adminAuditLog.actorId, email: adminAuditLog.actorEmail, name: user.name })
    .from(adminAuditLog)
    .leftJoin(user, eq(user.id, adminAuditLog.actorId));
  return [...new Map(rows.map((row) => [row.id, { id: row.id, name: row.name ?? row.email }])).values()];
}
