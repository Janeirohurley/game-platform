/** Who is an agent, and how one becomes one. */
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { agentOperations, agents } from "@/lib/db/schema/agents";
import { user } from "@/lib/db/schema/auth";
import { matchStakeHolds } from "@/lib/db/schema/match-stakes";
import { gameMatches, profiles } from "@/lib/db/schema/profiles";
import { referrals } from "@/lib/db/schema/referrals";
import { ledgerEntries, wallets } from "@/lib/db/schema/wallet";
import type { DbTx } from "@/lib/wallet/engine";
import { OWN, refuse } from "./errors";

export type Agent = typeof agents.$inferSelect;

const WORKED = ["active", "suspended"] as const;

export async function getAgent(userId: string): Promise<Agent | null> {
  const [row] = await db.select().from(agents).where(eq(agents.userId, userId));
  return row ?? null;
}

/** An agent account neither plays nor invites, even while it is suspended. */
export async function isAgent(userId: string): Promise<boolean> {
  return (await db.$count(agents, and(eq(agents.userId, userId), inArray(agents.status, [...WORKED])))) > 0;
}

/** What stops this account from being an agent. Null: nothing. */
export async function agentObstacle(userId: string, executor: Pick<typeof db, "select" | "$count"> = db): Promise<string | null> {
  const [account] = await executor.select({ confirmed: user.emailVerified, isBot: user.isBot }).from(user).where(eq(user.id, userId));
  if (!account || account.isBot) return "Ce compte ne peut pas devenir agent.";
  if (!account.confirmed) return "Confirme d’abord l’adresse mail de ce compte.";
  if (await executor.$count(referrals, eq(referrals.friendId, userId))) {
    return "Ce compte a un parrain. Il faut un compte neuf, créé sans parrain.";
  }
  const played =
    (await executor.$count(gameMatches, eq(gameMatches.userId, userId))) +
    (await executor.$count(matchStakeHolds, eq(matchStakeHolds.userId, userId)));
  return played ? "Ce compte a déjà joué. Il faut un compte neuf, qui n’a jamais joué." : null;
}

export async function applyAsAgent(userId: string, about: Pick<Agent, "fullName" | "phone" | "town" | "place">) {
  const obstacle = await agentObstacle(userId);
  if (obstacle) refuse(obstacle);
  const row = { ...about, status: "pending" as const, conditionsAcceptedAt: new Date(), adminNote: null, createdAt: new Date() };
  const written = await db
    .insert(agents)
    .values({ userId, ...row })
    // Refused before: the same account may ask again. An agent never goes back.
    .onConflictDoUpdate({ target: agents.userId, set: row, setWhere: inArray(agents.status, ["pending", "refused"]) })
    .returning({ userId: agents.userId });
  if (!written.length) refuse("Ce compte est déjà agent.");
}

/** Held during every operation of this agent: one at a time. */
export async function lockAgent(tx: DbTx, by: { userId: string } | { code: string }): Promise<Agent | null> {
  const [row] = await tx
    .select()
    .from(agents)
    .where("userId" in by ? eq(agents.userId, by.userId) : eq(agents.code, by.code))
    .for("update");
  return row ?? null;
}

/** Accept, refuse, suspend, put back. Gives the agent as it is now. */
export async function decideAgent(userId: string, wanted: "active" | "refused" | "suspended", adminId: string, note?: string): Promise<Agent> {
  if (wanted === "active" && userId === adminId) refuse(OWN);
  return db.transaction(async (tx) => {
    // Two agents accepted together must not take the same code.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('agent-code'))`);
    const agent = (await lockAgent(tx, { userId })) ?? refuse("Cet agent est introuvable.");
    const allowed =
      wanted === "active" ? ["pending", "suspended"] : wanted === "refused" ? ["pending"] : ["active"];
    if (!allowed.includes(agent.status)) refuse("Cette demande a déjà changé. Actualise la page.");
    if (wanted === "active" && agent.status === "pending") {
      const obstacle = await agentObstacle(userId, tx);
      if (obstacle) refuse(obstacle);
    }
    const [{ next }] = await tx.select({ next: sql<number>`coalesce(max(${agents.code}::int), 1000) + 1` }).from(agents);
    const [after] = await tx
      .update(agents)
      .set({
        status: wanted,
        code: agent.code ?? (wanted === "active" ? String(next) : null),
        adminNote: note ?? null,
        decidedBy: adminId,
        decidedAt: new Date(),
      })
      .where(eq(agents.userId, userId))
      .returning();
    return after;
  });
}

// ---------------------------------------------------------------------------
// Lists
// ---------------------------------------------------------------------------

const NAME = sql<string>`coalesce(${profiles.username}, ${user.name})`;

/** The agents at work, for the players. Neither the phone nor the full name. */
export async function listOpenAgents(code?: string) {
  return db
    .select({ code: sql<string>`${agents.code}`, name: NAME, image: user.image, town: agents.town, place: agents.place })
    .from(agents)
    .innerJoin(user, eq(user.id, agents.userId))
    .leftJoin(profiles, eq(profiles.userId, agents.userId))
    .where(and(eq(agents.status, "active"), isNull(user.deletionRequestedAt), code === undefined ? undefined : eq(agents.code, code)))
    .orderBy(asc(agents.town), asc(NAME))
    .limit(200);
}
export type OpenAgent = Awaited<ReturnType<typeof listOpenAgents>>[number];

/** Everything for the administrator: points in hand, money since a moment, commissions not received. */
export async function listAgentsAdmin(start: Date, userId?: string) {
  const since = (kind: "deposit" | "withdrawal") => sql<number>`(
    select coalesce(sum(o.money_minor), 0) from agent_operations o
    where o.agent_id = "agents"."user_id" and o.kind = ${kind} and o.status = 'done' and o.done_at >= ${start.toISOString()}
  )::float8`;
  return db
    .select({
      agent: agents,
      name: NAME,
      image: user.image,
      email: user.email,
      points: sql<number>`(
        select coalesce(sum(${ledgerEntries.amountMinor}), 0) from ${ledgerEntries}
        inner join ${wallets} on ${wallets.id} = ${ledgerEntries.walletId}
        where ${wallets.userId} = "agents"."user_id" and ${wallets.currency} = 'PTS'
      )::float8`,
      due: sql<number>`(
        select coalesce(sum(o.commission), 0) from agent_operations o
        where o.agent_id = "agents"."user_id" and o.status = 'done' and o.commission_paid_at is null
      )::float8`,
      deposits: since("deposit"),
      withdrawals: since("withdrawal"),
    })
    .from(agents)
    .innerJoin(user, eq(user.id, agents.userId))
    .leftJoin(profiles, eq(profiles.userId, agents.userId))
    .where(userId === undefined ? undefined : eq(agents.userId, userId))
    .orderBy(desc(agents.createdAt));
}

export const countAgentRequests = () => db.$count(agents, eq(agents.status, "pending"));

/** An agent at work must stop first: their points and their commissions would be lost. */
export const agentAtWork = (tx: DbTx, userId: string) => tx.$count(agents, and(eq(agents.userId, userId), eq(agents.status, "active")));

/** The account is emptied: the operations stay, without who it was. */
export async function forgetAgent(tx: DbTx, userId: string) {
  await tx.update(agents).set({ fullName: "", phone: "", town: "", place: "" }).where(eq(agents.userId, userId));
  await forgetPending(tx, userId);
}

/** Its codes shown and not used yet do nothing any more. */
export async function forgetPending(tx: DbTx, userId: string) {
  await tx
    .update(agentOperations)
    .set({ status: "cancelled", secret: null })
    .where(and(eq(agentOperations.status, "pending"), sql`${userId} in (${agentOperations.agentId}, ${agentOperations.playerId})`));
}
