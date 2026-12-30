/**
 * Players reported by other players. Nothing here is ever shown to the person
 * reported, not even when they are an admin: every read leaves out the
 * reports against `viewerId`.
 */
import { randomUUID } from "node:crypto";
import { and, countDistinct, desc, eq, gte, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";

import { isBanned, startOfDay } from "@/lib/admin/format";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { matchStakeHolds, matchStakes } from "@/lib/db/schema/match-stakes";
import { gameMatches, profiles } from "@/lib/db/schema/profiles";
import { reports } from "@/lib/db/schema/reports";
import { REPORT_REASONS, REPORT_TEXT_MAX, type ReportReason } from "./reasons";

const REPORTS_PER_DAY = 5;

export const reportSchema = z
  .object({
    reason: z.enum(Object.keys(REPORT_REASONS) as [ReportReason, ...ReportReason[]], "Choisis une raison."),
    text: z.string().trim().max(REPORT_TEXT_MAX, `Écris ${REPORT_TEXT_MAX} caractères au plus.`),
  })
  .refine(({ reason, text }) => reason !== "other" || text !== "", "Écris ce qui s’est passé.");

/** A person with an account which still exists. */
export async function canBeReported(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ isBot: user.isBot, deletedAt: user.deletedAt })
    .from(user)
    .where(eq(user.id, userId));
  return Boolean(row) && !row.isBot && !row.deletedAt;
}

/** The new report, or a sentence for the player. */
export async function createReport(input: {
  reporterId: string;
  reportedId: string;
  reason: unknown;
  text: unknown;
}): Promise<{ id: string } | { error: string }> {
  const { reporterId, reportedId } = input;
  const parsed = reportSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (reporterId === reportedId) return { error: "Tu ne peux pas te signaler toi-même." };
  if (!(await canBeReported(reportedId))) return { error: "Ce joueur ne peut pas être signalé." };

  return db.transaction(async (tx) => {
    // One at a time for this player: two sent together cannot pass the limit.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`report:${reporterId}`}))`);

    const [reporter] = await tx
      .select({ banned: user.banned, banExpires: user.banExpires, deletedAt: user.deletedAt })
      .from(user)
      .where(eq(user.id, reporterId));
    if (!reporter || reporter.deletedAt || isBanned(reporter)) {
      return { error: "Ton compte ne peut pas signaler un joueur." };
    }

    const [{ same, today }] = await tx
      .select({
        same: sql<number>`(count(*) filter (where ${reports.reportedId} = ${reportedId} and ${reports.status} = 'open'))::int`,
        today: sql<number>`(count(*) filter (where ${gte(reports.createdAt, startOfDay(0))}))::int`,
      })
      .from(reports)
      .where(eq(reports.reporterId, reporterId));
    if (same > 0) return { error: "Tu as déjà signalé ce joueur. Une personne va regarder." };
    if (today >= REPORTS_PER_DAY) {
      return { error: `Tu as déjà fait ${REPORTS_PER_DAY} signalements aujourd’hui. Reviens demain.` };
    }

    const id = randomUUID();
    await tx.insert(reports).values({ id, reporterId, reportedId, ...parsed.data });
    return { id };
  });
}

/** What the game server says of a table open now. */
export interface LiveRoom {
  roomId: string;
  gameId: string;
  playerIds: string[];
}

/**
 * Keeps the table only when both people sat there: in a finished match, a paid
 * one, or at a table open now.
 */
export async function noteRoom(reportId: string, roomId: string, liveRooms: () => Promise<LiveRoom[]>): Promise<void> {
  const [report] = await db.select().from(reports).where(eq(reports.id, reportId));
  if (!report) return;
  const both = [report.reporterId, report.reportedId];

  const [finished] = await db
    .select({ gameId: gameMatches.gameId })
    .from(gameMatches)
    .where(and(eq(gameMatches.roomId, roomId), inArray(gameMatches.userId, both)))
    .groupBy(gameMatches.gameId)
    .having(eq(countDistinct(gameMatches.userId), 2));
  const [paid] = finished
    ? []
    : await db
        .select({ gameId: matchStakes.gameId })
        .from(matchStakes)
        .innerJoin(matchStakeHolds, eq(matchStakeHolds.matchStakeId, matchStakes.id))
        .where(and(eq(matchStakes.roomId, roomId), inArray(matchStakeHolds.userId, both)))
        .groupBy(matchStakes.gameId)
        .having(eq(countDistinct(matchStakeHolds.userId), 2));
  const gameId =
    (finished ?? paid)?.gameId ??
    (await liveRooms()).find((room) => room.roomId === roomId && both.every((id) => room.playerIds.includes(id)))?.gameId;

  if (gameId) await db.update(reports).set({ roomId, gameId }).where(eq(reports.id, reportId));
}

// ---------------------------------------------------------------------------
// The administration
// ---------------------------------------------------------------------------

const visibleTo = (viewerId: string) => ne(reports.reportedId, viewerId);

export async function countOpenReports(viewerId: string): Promise<number> {
  return db.$count(reports, and(visibleTo(viewerId), eq(reports.status, "open")));
}

/** One page of reports, the open ones first, and how many behind each filter. */
export async function listReports(options: {
  viewerId: string;
  status?: "open" | "closed";
  page: number;
  pageSize: number;
}) {
  const { viewerId, status, page, pageSize } = options;
  const reporter = alias(user, "reporter");
  const reporterProfile = alias(profiles, "reporter_profile");
  const decider = alias(user, "decider");
  const visible = visibleTo(viewerId);

  const [counts] = await db
    .select({
      open: sql<number>`(count(*) filter (where ${reports.status} = 'open'))::int`,
      closed: sql<number>`(count(*) filter (where ${reports.status} = 'closed'))::int`,
    })
    .from(reports)
    .where(visible);

  const rows = await db
    .select({
      id: reports.id,
      reason: reports.reason,
      text: reports.text,
      roomId: reports.roomId,
      gameId: reports.gameId,
      status: reports.status,
      decision: reports.decision,
      decidedAt: reports.decidedAt,
      createdAt: reports.createdAt,
      decidedBy: decider.name,
      reporterName: sql<string>`coalesce(${reporterProfile.username}, ${reporter.name})`,
      reported: {
        id: user.id,
        name: sql<string>`coalesce(${profiles.username}, ${user.name})`,
        gamerTag: profiles.username,
        image: user.image,
        banned: user.banned,
        banExpires: user.banExpires,
        deletedAt: user.deletedAt,
      },
      /** How many different people reported this player, since ever. */
      people: sql<number>`(select count(distinct r.reporter_id) from reports r where r.reported_id = ${user.id})::int`,
      paidMatchId: matchStakes.id,
    })
    .from(reports)
    .innerJoin(user, eq(user.id, reports.reportedId))
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .innerJoin(reporter, eq(reporter.id, reports.reporterId))
    .leftJoin(reporterProfile, eq(reporterProfile.userId, reporter.id))
    .leftJoin(decider, eq(decider.id, reports.decidedBy))
    .leftJoin(matchStakes, and(eq(matchStakes.roomId, reports.roomId), isNotNull(matchStakes.returnSeconds)))
    .where(and(visible, status && eq(reports.status, status)))
    .orderBy(desc(eq(reports.status, "open")), desc(reports.createdAt), reports.id)
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  return { rows, counts, total: status ? counts[status] : counts.open + counts.closed };
}

export type ReportRow = Awaited<ReturnType<typeof listReports>>["rows"][number];

/** The player of an open report, unless it is about the admin who decides. */
export async function reportedPlayer(reportId: string, adminId: string): Promise<string | null> {
  const [row] = await db
    .select({ reportedId: reports.reportedId })
    .from(reports)
    .where(and(eq(reports.id, reportId), eq(reports.status, "open"), visibleTo(adminId)));
  return row?.reportedId ?? null;
}

/** Closes this report. False when it was closed meanwhile. */
export async function dismissReport(reportId: string, adminId: string): Promise<boolean> {
  const closed = await db
    .update(reports)
    .set({ status: "closed", decision: "dismissed", decidedBy: adminId, decidedAt: new Date() })
    .where(and(eq(reports.id, reportId), eq(reports.status, "open"), visibleTo(adminId)))
    .returning({ id: reports.id });
  return closed.length > 0;
}

/** The account is disabled: that answers every open report against this player. */
export async function closeAsDisabled(reportedId: string, adminId: string): Promise<void> {
  await db
    .update(reports)
    .set({ status: "closed", decision: "disabled", decidedBy: adminId, decidedAt: new Date() })
    .where(and(eq(reports.reportedId, reportedId), eq(reports.status, "open")));
}
