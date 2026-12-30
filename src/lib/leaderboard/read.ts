import "server-only";

import { and, eq, gte, lt } from "drizzle-orm";

import { isBanned } from "@/lib/admin/format";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { gameMatches, profiles } from "@/lib/db/schema/profiles";
import { buildBoard, buildPeriod, type Board, type Period, type Player } from "./board";
import { dayStart, type Choice } from "./periods";

export const FIRST_LINES = 7;
export const MORE_LINES = 20;

const FRESH_MS = 60_000;
const kept = new Map<string, { until: number; period: Promise<Period> }>();

async function readPeriod(start: number, end: number, midnight: number | null, now: number): Promise<Period> {
  const rows = await db
    .select({
      roomId: gameMatches.roomId,
      userId: gameMatches.userId,
      gameId: gameMatches.gameId,
      outcome: gameMatches.outcome,
      durationSeconds: gameMatches.durationSeconds,
      leftEarly: gameMatches.leftEarly,
      opponentIds: gameMatches.opponentIds,
      playedAt: gameMatches.playedAt,
      isBot: user.isBot,
      banned: user.banned,
      banExpires: user.banExpires,
      deletionRequestedAt: user.deletionRequestedAt,
      deletedAt: user.deletedAt,
      username: profiles.username,
      displayName: profiles.displayName,
      avatarUrl: profiles.avatarUrl,
      isPublic: profiles.isPublic,
    })
    .from(gameMatches)
    .innerJoin(user, eq(user.id, gameMatches.userId))
    .leftJoin(profiles, eq(profiles.userId, gameMatches.userId))
    .where(and(gte(gameMatches.playedAt, new Date(start)), lt(gameMatches.playedAt, new Date(end))));

  // Every account of a match has its own row: an opponent missing here is a guest.
  const players = new Map<string, Player>();
  for (const row of rows) {
    players.set(row.userId, {
      username: row.username,
      name: row.displayName || row.username,
      avatarUrl: row.avatarUrl,
      isPublic: row.isPublic ?? false,
      isPlayer: !row.isBot && !isBanned(row),
      gone: Boolean(row.deletionRequestedAt || row.deletedAt),
    });
  }
  const matches = rows.map((row) => ({
    ...row,
    opponentIds: Array.isArray(row.opponentIds) ? (row.opponentIds as string[]) : [],
  }));
  return buildPeriod(matches, players, { at: now, midnight });
}

/** The leaderboard of a choice for one reader. The count is kept a minute; the reader's line is not. */
export async function getBoard(choice: Choice, viewerId: string | null): Promise<Board> {
  const now = Date.now();
  // No arrows today, nor in a period which is over.
  const midnight = choice.current && choice.period !== "jour" ? dayStart(now) : null;
  const key = `${choice.start} ${choice.end} ${midnight}`;

  let entry = kept.get(key);
  if (!entry || entry.until <= now) {
    for (const [old, { until }] of kept) if (until <= now) kept.delete(old);
    entry = { until: now + FRESH_MS, period: readPeriod(choice.start, choice.end, midnight, now) };
    kept.set(key, entry);
    entry.period.catch(() => kept.delete(key));
  }
  return buildBoard(await entry.period, {
    game: choice.game,
    listed: FIRST_LINES + choice.more * MORE_LINES,
    viewerId,
  });
}
