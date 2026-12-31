/** The history of the connections: who came in, who was refused, from where. */
import { randomUUID } from "node:crypto";
import { and, eq, isNull, lt, notExists, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { accountEvents, connections } from "@/lib/db/schema/account-file";
import { session, user } from "@/lib/db/schema/auth";
import { LEGAL } from "@/lib/legal";

type Connection = Pick<typeof connections.$inferInsert, "userId" | "result" | "ipAddress" | "userAgent" | "sessionId">;

/** Writes the date of what no other table dates. */
export const recordEvent = async (
  userId: string,
  kind: (typeof accountEvents.$inferInsert)["kind"],
  executor: Pick<typeof db, "insert"> = db,
) => {
  await executor.insert(accountEvents).values({ id: randomUUID(), userId, kind });
};

/** Never stops a sign-in: a line which could not be written is only logged. */
export async function recordConnection(connection: Connection): Promise<void> {
  await db
    .insert(connections)
    .values({ id: randomUUID(), ...connection })
    .onConflictDoNothing()
    .catch((error) => console.error("[connections] not written:", error));
}

/** Before the sessions of an account are deleted: each one must have its line. */
export async function keepOpenConnections(userId: string, executor: Pick<typeof db, "insert" | "select"> = db): Promise<void> {
  const open = await executor
    .select()
    .from(session)
    .where(and(eq(session.userId, userId), isNull(session.impersonatedBy)));
  if (open.length === 0) return;
  await executor
    .insert(connections)
    .values(
      open.map(({ id, ipAddress, userAgent, createdAt }) => ({
        id: randomUUID(), userId, result: "in" as const, ipAddress, userAgent, sessionId: id, createdAt,
      })),
    )
    .onConflictDoNothing();
}

/** Too old, except for an excluded account: its history goes when it is erased. */
export async function dropOldConnections(): Promise<void> {
  await db.delete(connections).where(
    and(
      lt(connections.createdAt, new Date(Date.now() - LEGAL.connectionDays * 86_400_000)),
      notExists(
        db.select({ one: sql`1` }).from(user).where(and(eq(user.id, connections.userId), sql`${user.excludedAt} is not null and ${user.deletedAt} is null`)),
      ),
    ),
  );
}
