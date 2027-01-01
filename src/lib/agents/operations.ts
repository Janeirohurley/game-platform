/**
 * What an agent does with the players and with the office.
 *
 * Money rules:
 *  - points move once, in the transaction that writes the line « done »;
 *  - every operation holds the line of the agent first, then its own line,
 *    then the wallets: two clicks, two phones or two agents cannot both win;
 *  - a number to type is used once, within ten minutes and five tries;
 *  - commissions are written with the operation and paid later, from the
 *    account of the site, never by the player.
 */
import { randomInt, randomUUID } from "node:crypto";
import { and, desc, eq, gte, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { isBanned } from "@/lib/admin/format";
import { db } from "@/lib/db";
import { agentOperations, agents } from "@/lib/db/schema/agents";
import { user } from "@/lib/db/schema/auth";
import { profiles } from "@/lib/db/schema/profiles";
import { wallets } from "@/lib/db/schema/wallet";
import { dayStart } from "@/lib/leaderboard/periods";
import { recordCash } from "@/lib/wallet/cash";
import { postInternalMovementInTx, type DbTx } from "@/lib/wallet/engine";
import { assertGiftKept, getGiftMinor } from "@/lib/wallet/gifts";
import { fromSitePosting, invert, SITE_ACCOUNT, type PostingLeg } from "@/lib/wallet/ledger";
import { POINTS_CURRENCY } from "@/lib/wallet/points-types";
import { pointsFor } from "@/lib/wallet/prices";
import { getWalletSettings } from "@/lib/wallet/settings";
import { ensureWallet } from "@/lib/wallet/wallet";
import { notify } from "@/lib/mails/notify";
import { readClosedRules } from "@/lib/site-rules";
import { lockAgent, type Agent } from "./agents";
import { AGENT_CLOSED, OWN, refuse, RulesError } from "./errors";
import { commissionOf, DAILY_TRIES, lastPayday, SECRET_MINUTES, SECRET_TRIES, withdrawalTerms } from "./rules";
import { getAgentSettings, getOpenAgents } from "./settings";

export type Operation = typeof agentOperations.$inferSelect;
type Open = NonNullable<Awaited<ReturnType<typeof getOpenAgents>>>;

const CLOSED = "Les agents sont fermés pour le moment.";
const PRICE = "Le prix vient de changer. Regarde le nouveau montant.";
const LATE = "Cette demande n’est plus valable. Recommence.";

const openAgents = async (): Promise<Open> => (await getOpenAgents()) ?? refuse(CLOSED);
/** For a new operation: one already prepared goes to its end. */
async function openFor(kind: "deposit" | "withdrawal"): Promise<Open> {
  if ((await readClosedRules()).includes(`${kind}:agent`)) refuse(AGENT_CLOSED[kind]);
  return openAgents();
}
const inTenMinutes = () => new Date(Date.now() + SECRET_MINUTES * 60_000);
const newSecret = () => String(randomInt(1_000_000)).padStart(6, "0");
const isLate = (operation: Operation) => operation.expiresAt !== null && operation.expiresAt <= new Date();

// ---------------------------------------------------------------------------
// Who
// ---------------------------------------------------------------------------

/** A player in front of an agent, by username. Null: nobody, or an account which cannot do this. */
export async function findPlayer(username: string) {
  const [row] = await db
    .select({ id: user.id, name: profiles.username, image: user.image })
    .from(profiles)
    .innerJoin(user, eq(user.id, profiles.userId))
    .leftJoin(agents, eq(agents.userId, user.id))
    .where(
      and(
        sql`lower(${profiles.username}) = lower(${username.trim().replace(/^@/, "")})`,
        eq(user.isBot, false),
        isNull(user.deletionRequestedAt),
        sql`${user.banned} is not true`,
        sql`coalesce(${agents.status}, 'refused') not in ('active', 'suspended')`,
      ),
    );
  return row ?? null;
}

async function playerFor(username: string, agentId: string) {
  const player = (await findPlayer(username)) ?? refuse("Ce joueur est introuvable. Vérifie son nom.");
  if (player.id === agentId) refuse("Tu ne peux pas faire ça avec ton propre compte.");
  return player;
}

async function workingAgent(tx: DbTx, by: Parameters<typeof lockAgent>[1]): Promise<Agent> {
  const agent = await lockAgent(tx, by);
  if (!agent || agent.status !== "active") {
    return refuse("code" in by ? "Aucun agent n’a ce code. Vérifie-le avec lui." : "Ton compte agent n’est pas en service.");
  }
  return agent;
}

/** What the player reads once, before the first time with an agent. */
export async function acceptAgentRules(userId: string) {
  const wallet = await ensureWallet(userId, POINTS_CURRENCY);
  await db.update(wallets).set({ agentRulesAt: new Date() }).where(and(eq(wallets.id, wallet.id), isNull(wallets.agentRulesAt)));
}

async function playerWallet(playerId: string) {
  const wallet = await ensureWallet(playerId, POINTS_CURRENCY);
  if (!wallet.agentRulesAt) throw new RulesError("Lis d’abord les règles avec un agent.");
  return wallet;
}

// ---------------------------------------------------------------------------
// The movement itself
// ---------------------------------------------------------------------------

/** The money this agent handled today, with the players only. */
async function handledToday(executor: Pick<typeof db, "select">, agentId: string, currency: string): Promise<number> {
  const [row] = await executor
    .select({ total: sql<number>`coalesce(sum(${agentOperations.moneyMinor}), 0)::float8` })
    .from(agentOperations)
    .where(
      and(
        eq(agentOperations.agentId, agentId),
        eq(agentOperations.status, "done"),
        ne(agentOperations.kind, "cash_out"),
        eq(agentOperations.currency, currency),
        gte(agentOperations.doneAt, new Date(dayStart(Date.now()))),
      ),
    );
  return row.total;
}

/** Moves the points of a deposit or of a withdrawal and closes its line. The agent is locked. */
async function finish(tx: DbTx, operation: Operation, agent: Agent, { settings, prices }: Open): Promise<Operation> {
  const { kind, points, agentPoints, moneyMinor, currency, id } = operation;
  if ((await handledToday(tx, agent.userId, currency)) + moneyMinor > settings.dailyLimitMinor) {
    refuse("Cet agent a atteint sa limite du jour.");
  }
  const people = await tx
    .select({ banned: user.banned, banExpires: user.banExpires })
    .from(user)
    .where(inArray(user.id, [agent.userId, operation.playerId!]));
  if (people.length < 2 || people.some((account) => isBanned(account))) refuse("Un des deux comptes est bloqué.");
  // The price of the line must still be the one of today.
  const terms = kind === "deposit" ? { moneyMinor: points * prices.buyMinorPerPoint, agentPoints: points } : withdrawalTerms(points, prices);
  if (currency !== prices.currency || terms?.moneyMinor !== moneyMinor || terms.agentPoints !== agentPoints) refuse(PRICE);

  const [own, players] = await Promise.all([
    ensureWallet(agent.userId, POINTS_CURRENCY, tx),
    ensureWallet(operation.playerId!, POINTS_CURRENCY, tx),
  ]);
  const wallet = (walletId: string, amountMinor: number): PostingLeg => ({ account: "wallet", walletId, amountMinor });
  const deposit = kind === "deposit";
  const legs = deposit
    ? [wallet(own.id, -points), wallet(players.id, points)]
    : [
        wallet(players.id, -points),
        wallet(own.id, agentPoints),
        ...(points > agentPoints ? [{ account: SITE_ACCOUNT, walletId: null, amountMinor: points - agentPoints }] : []),
      ];
  const { transaction } = await postInternalMovementInTx(tx, {
    type: "adjustment",
    // Filed under the player: the agent reads the operations of their own page.
    walletId: players.id,
    currency: POINTS_CURRENCY,
    posting: { legs },
    idempotencyKey: `agent:${id}`,
    metadata: {
      kind: "agent",
      direction: deposit ? "credit" : "debit",
      reason: deposit ? `Achat chez l’agent ${agent.code}` : `Retrait chez l’agent ${agent.code}`,
      operationId: id,
    },
  });
  // The one who sends the points receives money for them.
  await assertGiftKept(tx, deposit ? own.id : players.id, transaction.id);
  const [done] = await tx
    .update(agentOperations)
    .set({
      status: "done",
      agentId: agent.userId,
      secret: null,
      doneAt: new Date(),
      transactionId: transaction.id,
      commission: commissionOf(points, deposit ? settings.depositBps : settings.withdrawalBps),
    })
    .where(eq(agentOperations.id, id))
    .returning();
  notify(`agent.${deposit ? "deposit" : "withdrawal"}`, operation.playerId!, { points, moneyMinor, currency, code: agent.code });
  return done;
}

type Draft = Pick<Operation, "kind" | "agentId" | "playerId" | "points" | "agentPoints" | "moneyMinor" | "currency" | "idempotencyKey"> &
  Partial<Pick<Operation, "secret" | "expiresAt">>;

/** The same send twice finds its first line. */
async function write(tx: DbTx, draft: Draft): Promise<{ operation: Operation; again: boolean }> {
  const [written] = await tx
    .insert(agentOperations)
    .values({ id: randomUUID(), status: "pending", ...draft })
    .onConflictDoNothing({ target: agentOperations.idempotencyKey })
    .returning();
  if (written) return { operation: written, again: false };
  const [operation] = await tx.select().from(agentOperations).where(eq(agentOperations.idempotencyKey, draft.idempotencyKey));
  return { operation, again: true };
}

function termsOf(points: number, { prices, settings }: Open) {
  if (points < prices.minWithdrawalPoints) refuse(`Le minimum est ${prices.minWithdrawalPoints} points.`);
  const terms = withdrawalTerms(points, prices) ?? refuse(CLOSED);
  if (terms.moneyMinor > settings.dailyLimitMinor) refuse("C’est plus que la limite d’un agent pour une journée.");
  return { points, agentPoints: terms.agentPoints, moneyMinor: terms.moneyMinor, currency: prices.currency };
}

// ---------------------------------------------------------------------------
// Deposit: the player gave the money, the agent sends the points
// ---------------------------------------------------------------------------

export async function depositAtAgent(input: { agentId: string; username: string; moneyMinor: number; points: number; key: string }) {
  const open = await openFor("deposit");
  const player = await playerFor(input.username, input.agentId);
  if (pointsFor(input.moneyMinor, open.prices.buyMinorPerPoint) !== input.points) refuse(PRICE);
  return db.transaction(async (tx) => {
    const agent = await workingAgent(tx, { userId: input.agentId });
    const { operation, again } = await write(tx, {
      kind: "deposit", agentId: input.agentId, playerId: player.id,
      points: input.points, agentPoints: input.points, moneyMinor: input.moneyMinor, currency: open.prices.currency,
      idempotencyKey: `agent:${input.agentId}:${input.key}`,
    });
    return again ? operation : finish(tx, operation, agent, open);
  });
}

// ---------------------------------------------------------------------------
// Withdrawal, three ways to the same end
// ---------------------------------------------------------------------------

/** 1. The player types the code of the agent, and confirms. */
export async function withdrawAtAgent(input: { playerId: string; code: string; points: number; moneyMinor: number; key: string }) {
  const open = await openFor("withdrawal");
  const terms = termsOf(input.points, open);
  if (terms.moneyMinor !== input.moneyMinor) refuse(PRICE);
  await playerWallet(input.playerId);
  return db.transaction(async (tx) => {
    const agent = await workingAgent(tx, { code: input.code });
    if (agent.userId === input.playerId) refuse("Tu ne peux pas faire ça avec ton propre compte.");
    const { operation, again } = await write(tx, {
      kind: "withdrawal", agentId: agent.userId, playerId: input.playerId, ...terms,
      idempotencyKey: `agent:${input.playerId}:${input.key}`,
    });
    return again ? operation : finish(tx, operation, agent, open);
  });
}

/** 2. The agent prepares it; the player reads a number, the agent types it. The number stays here. */
export async function prepareWithdrawal(input: { agentId: string; username: string; points: number; key: string }) {
  const open = await openFor("withdrawal");
  const player = await playerFor(input.username, input.agentId);
  const terms = termsOf(input.points, open);
  return db.transaction(async (tx) => {
    await workingAgent(tx, { userId: input.agentId });
    // One at a time between these two: the one before is forgotten.
    await tx
      .update(agentOperations)
      .set({ status: "cancelled", secret: null })
      .where(
        and(
          eq(agentOperations.agentId, input.agentId),
          eq(agentOperations.playerId, player.id),
          eq(agentOperations.status, "pending"),
          ne(agentOperations.idempotencyKey, `agent:${input.agentId}:${input.key}`),
        ),
      );
    const { operation } = await write(tx, {
      kind: "withdrawal", agentId: input.agentId, playerId: player.id, ...terms,
      secret: newSecret(), expiresAt: inTenMinutes(),
      idempotencyKey: `agent:${input.agentId}:${input.key}`,
    });
    return { id: operation.id, moneyMinor: operation.moneyMinor, agentPoints: operation.agentPoints };
  });
}

/** One try with a number. False: wrong number, and the try is counted. */
async function trySecret(tx: DbTx, operation: Operation, typed: string): Promise<boolean> {
  if (operation.status !== "pending" || !operation.secret || isLate(operation)) return refuse(LATE);
  if (operation.secret === typed.replace(/\s/g, "")) return true;
  const tries = operation.tries + 1;
  await tx
    .update(agentOperations)
    .set({ tries, ...(tries >= SECRET_TRIES && { status: "cancelled" as const, secret: null }) })
    .where(eq(agentOperations.id, operation.id));
  return false;
}

/** A number is worth five tries, and a new request gives a new one: the day has its own limit. */
async function refuseGuessing(tx: DbTx, { agentId, playerId }: Operation) {
  const [wallet] = await tx.select({ rules: wallets.agentRulesAt }).from(wallets).where(and(eq(wallets.userId, playerId!), eq(wallets.currency, POINTS_CURRENCY)));
  // Before the rules, the player cannot see the number.
  if (!wallet?.rules) refuse("Le joueur doit d’abord lire les règles sur son téléphone.");
  const wrong = (who: typeof agentOperations.agentId | typeof agentOperations.playerId, id: string) =>
    sql<number>`coalesce(sum(${agentOperations.tries}) filter (where ${who} = ${id}), 0)::int`;
  const [today] = await tx
    .select({ agent: wrong(agentOperations.agentId, agentId!), player: wrong(agentOperations.playerId, playerId!) })
    .from(agentOperations)
    .where(
      and(
        eq(agentOperations.kind, "withdrawal"),
        or(eq(agentOperations.agentId, agentId!), eq(agentOperations.playerId, playerId!)),
        gte(agentOperations.createdAt, new Date(dayStart(Date.now()))),
      ),
    );
  if (Math.max(today.agent, today.player) >= DAILY_TRIES) {
    refuse("Trop de mauvais codes aujourd’hui. Le joueur peut encore faire son retrait depuis son téléphone.");
  }
}

/** Null: a wrong number. It is an answer and not an error, or the try would not be written. */
export async function confirmWithdrawal(input: { agentId: string; id: string; secret: string }): Promise<Operation | null> {
  const open = await openAgents();
  return db.transaction(async (tx) => {
    const agent = await workingAgent(tx, { userId: input.agentId });
    const [operation] = await tx
      .select()
      .from(agentOperations)
      .where(and(eq(agentOperations.id, input.id), eq(agentOperations.agentId, input.agentId), eq(agentOperations.kind, "withdrawal")))
      .for("update");
    if (!operation) return refuse(LATE);
    if (operation.status === "done") return operation;
    await refuseGuessing(tx, operation);
    return (await trySecret(tx, operation, input.secret)) ? finish(tx, operation, agent, open) : null;
  });
}

/** 3. The player prepares it and shows it; the agent who opens the address takes it. */
export async function createTicket(input: { playerId: string; points: number; key: string }) {
  const open = await openFor("withdrawal");
  const terms = termsOf(input.points, open);
  await playerWallet(input.playerId);
  return db.transaction(async (tx) => {
    const key = `agent:${input.playerId}:${input.key}`;
    await tx
      .update(agentOperations)
      .set({ status: "cancelled" })
      .where(
        and(eq(agentOperations.playerId, input.playerId), isNull(agentOperations.agentId), eq(agentOperations.status, "pending"), ne(agentOperations.idempotencyKey, key)),
      );
    const { operation } = await write(tx, { kind: "withdrawal", agentId: null, playerId: input.playerId, ...terms, expiresAt: inTenMinutes(), idempotencyKey: key });
    return operation;
  });
}

export async function readTicket(id: string) {
  const [row] = await db
    .select({ operation: agentOperations, name: sql<string>`coalesce(${profiles.username}, ${user.name})`, image: user.image })
    .from(agentOperations)
    .innerJoin(user, eq(user.id, agentOperations.playerId))
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(and(eq(agentOperations.id, id), eq(agentOperations.status, "pending"), isNull(agentOperations.agentId)));
  return row && !isLate(row.operation) ? row : null;
}

export async function takeTicket(input: { agentId: string; id: string }): Promise<Operation> {
  const open = await openAgents();
  return db.transaction(async (tx) => {
    const agent = await workingAgent(tx, { userId: input.agentId });
    const [operation] = await tx.select().from(agentOperations).where(eq(agentOperations.id, input.id)).for("update");
    if (operation?.status === "done" && operation.agentId === input.agentId) return operation;
    if (!operation || operation.kind !== "withdrawal" || operation.agentId || operation.status !== "pending" || isLate(operation)) refuse(LATE);
    if (operation.playerId === input.agentId) refuse("Tu ne peux pas faire ça avec ton propre compte.");
    return finish(tx, operation, agent, open);
  });
}

/** The player or the agent says no. Only their own, and only before the end. */
export async function cancelOperation(id: string, userId: string): Promise<void> {
  await db
    .update(agentOperations)
    .set({ status: "cancelled", secret: null })
    .where(and(eq(agentOperations.id, id), eq(agentOperations.status, "pending"), sql`${userId} in (${agentOperations.agentId}, ${agentOperations.playerId})`));
}

// ---------------------------------------------------------------------------
// The agent and the office
// ---------------------------------------------------------------------------

/** Points given back at the purchase price. They leave when the office types the number. */
export async function askCash(input: { agentId: string; points: number; key: string }) {
  const { prices } = await openAgents();
  const own = await ensureWallet(input.agentId, POINTS_CURRENCY);
  return db.transaction(async (tx) => {
    const agent = await lockAgent(tx, { userId: input.agentId });
    if (!agent?.code) refuse("Ton compte agent n’est pas en service.");
    if (input.points > (await balanceOf(tx, own.id)) - (await getGiftMinor(own.id, tx))) refuse("Tu n’as pas assez de points.");
    const key = `agent:${input.agentId}:${input.key}`;
    await tx
      .update(agentOperations)
      .set({ status: "cancelled", secret: null })
      .where(
        and(eq(agentOperations.agentId, input.agentId), eq(agentOperations.kind, "cash_out"), eq(agentOperations.status, "pending"), ne(agentOperations.idempotencyKey, key)),
      );
    const { operation, again } = await write(tx, {
      kind: "cash_out", agentId: input.agentId, playerId: null, points: input.points, agentPoints: input.points,
      moneyMinor: input.points * prices.buyMinorPerPoint, currency: prices.currency, secret: newSecret(), idempotencyKey: key,
    });
    if (!again) notify("agent.cash.ask", input.agentId, operation);
    return operation;
  });
}

async function balanceOf(tx: Pick<typeof db, "execute">, walletId: string): Promise<number> {
  const [row] = await tx.execute<{ total: string }>(sql`select coalesce(sum(amount_minor), 0)::text as total from ledger_entries where wallet_id = ${walletId}`);
  return Number(row.total);
}

/** The administrator gave the money and types the number of the agent. Null: a wrong number. */
export async function giveCash(input: { agentId: string; id: string; secret: string; adminId: string }): Promise<Operation | null> {
  if (input.agentId === input.adminId) refuse(OWN);
  const [own, prices] = await Promise.all([ensureWallet(input.agentId, POINTS_CURRENCY), getWalletSettings()]);
  return db.transaction(async (tx) => {
    const agent = (await lockAgent(tx, { userId: input.agentId })) ?? refuse("Cet agent est introuvable.");
    const [operation] = await tx
      .select()
      .from(agentOperations)
      .where(and(eq(agentOperations.id, input.id), eq(agentOperations.agentId, input.agentId), eq(agentOperations.kind, "cash_out")))
      .for("update");
    if (!operation) return refuse(LATE);
    if (operation.status === "done") return operation;
    // The agent may have asked days ago: the money must be the one of today.
    if (operation.currency !== prices.currency || operation.moneyMinor !== operation.points * (prices.buyMinorPerPoint ?? 0)) {
      refuse("Le prix a changé depuis cette demande. L’agent doit en faire une nouvelle.");
    }
    if (!(await trySecret(tx, operation, input.secret))) return null;

    const key = `agent:${operation.id}`;
    const reason = `Argent donné à l’agent ${agent.code}`;
    const { transaction } = await postInternalMovementInTx(tx, {
      type: "adjustment",
      walletId: own.id,
      currency: POINTS_CURRENCY,
      posting: invert(fromSitePosting({ walletId: own.id, amountMinor: operation.points })),
      idempotencyKey: key,
      metadata: { kind: "agent_cash", direction: "debit", reason, adminId: input.adminId, operationId: operation.id },
    });
    await assertGiftKept(tx, own.id, transaction.id);
    await recordCash(tx, {
      kind: "agent", amountMinor: -operation.moneyMinor, currency: operation.currency, reason,
      adminId: input.adminId, idempotencyKey: key, transactionId: transaction.id,
    });
    const [done] = await tx
      .update(agentOperations)
      .set({ status: "done", secret: null, doneAt: new Date(), transactionId: transaction.id })
      .where(eq(agentOperations.id, operation.id))
      .returning();
    return done;
  });
}

const unpaid = (agentId: string) =>
  and(eq(agentOperations.agentId, agentId), eq(agentOperations.status, "done"), isNull(agentOperations.commissionPaidAt));

/** « Recevoir »: everything earned before the last payday. Gives the points received. */
export async function receiveCommissions(agentId: string): Promise<number> {
  const { payday } = await getAgentSettings();
  if (payday === null) return refuse(CLOSED);
  const own = await ensureWallet(agentId, POINTS_CURRENCY);
  return db.transaction(async (tx) => {
    const agent = await lockAgent(tx, { userId: agentId });
    if (!agent?.code) return refuse("Ton compte agent n’est pas en service.");
    const paid = await tx
      .update(agentOperations)
      .set({ commissionPaidAt: new Date() })
      .where(and(unpaid(agentId), lt(agentOperations.doneAt, lastPayday(payday))))
      .returning({ id: agentOperations.id, commission: agentOperations.commission });
    const total = paid.reduce((sum, { commission }) => sum + commission, 0);
    if (total === 0) return refuse("Rien à recevoir pour le moment.");
    await postInternalMovementInTx(tx, {
      type: "adjustment",
      walletId: own.id,
      currency: POINTS_CURRENCY,
      posting: fromSitePosting({ walletId: own.id, amountMinor: total }),
      idempotencyKey: `agent-commissions:${paid.map(({ id }) => id).sort()[0]}`,
      metadata: { kind: "commission", direction: "credit", reason: "Commissions d’agent" },
    });
    notify("agent.commission", agentId, { points: total });
    return total;
  });
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/** The numbers of the page of an agent. */
export async function getAgentNumbers(agentId: string) {
  const [settings, own] = await Promise.all([getAgentSettings(), ensureWallet(agentId, POINTS_CURRENCY)]);
  const ready = settings.payday === null ? null : lastPayday(settings.payday).toISOString();
  const [balance, [due]] = await Promise.all([
    balanceOf(db, own.id),
    db
      .select({
        earned: sql<number>`coalesce(sum(${agentOperations.commission}), 0)::float8`,
        ready: sql<number>`coalesce(sum(${agentOperations.commission}) filter (where ${agentOperations.doneAt} < ${ready}::timestamp), 0)::float8`,
        deposits: sql<number>`coalesce(sum(${agentOperations.commission}) filter (where ${agentOperations.kind} = 'deposit'), 0)::float8`,
        withdrawals: sql<number>`coalesce(sum(${agentOperations.commission}) filter (where ${agentOperations.kind} = 'withdrawal'), 0)::float8`,
        depositCount: sql<number>`(count(*) filter (where ${agentOperations.kind} = 'deposit'))::int`,
        withdrawalCount: sql<number>`(count(*) filter (where ${agentOperations.kind} = 'withdrawal'))::int`,
      })
      .from(agentOperations)
      .where(unpaid(agentId)),
  ]);
  return { balance, ...due };
}

/** The commissions already received, day by day. */
export async function listPaidCommissions(agentId: string) {
  return db
    .select({ at: sql<Date>`${agentOperations.commissionPaidAt}`.mapWith(agentOperations.commissionPaidAt), points: sql<number>`sum(${agentOperations.commission})::float8` })
    .from(agentOperations)
    .where(and(eq(agentOperations.agentId, agentId), sql`${agentOperations.commissionPaidAt} is not null`))
    .groupBy(agentOperations.commissionPaidAt)
    .orderBy(desc(agentOperations.commissionPaidAt))
    .limit(20);
}

/** What an agent did, the last one first. */
export async function listOperations(agentId: string, { page, pageSize }: { page: number; pageSize: number }) {
  const where = and(eq(agentOperations.agentId, agentId), eq(agentOperations.status, "done"));
  const [rows, total] = await Promise.all([
    db
      .select({
        id: agentOperations.id, kind: agentOperations.kind, points: agentOperations.points, agentPoints: agentOperations.agentPoints,
        moneyMinor: agentOperations.moneyMinor, currency: agentOperations.currency, commission: agentOperations.commission,
        doneAt: sql<Date>`${agentOperations.doneAt}`.mapWith(agentOperations.doneAt),
        player: sql<string | null>`coalesce(${profiles.username}, ${user.name})`,
      })
      .from(agentOperations)
      .leftJoin(user, eq(user.id, agentOperations.playerId))
      .leftJoin(profiles, eq(profiles.userId, agentOperations.playerId))
      .where(where)
      .orderBy(desc(agentOperations.doneAt))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.$count(agentOperations, where),
  ]);
  return { rows, total };
}
export type OperationRow = Awaited<ReturnType<typeof listOperations>>["rows"][number];

/** What waits for this agent at the office. The number is for the agent only. */
export async function getCashRequest(agentId: string): Promise<Operation | null> {
  const [row] = await db
    .select()
    .from(agentOperations)
    .where(and(eq(agentOperations.agentId, agentId), eq(agentOperations.kind, "cash_out"), eq(agentOperations.status, "pending")));
  return row ?? null;
}

/** What an agent just prepared for this player, with the number to show. */
export async function getRequestForPlayer(playerId: string) {
  const [wallet] = await db.select({ rules: wallets.agentRulesAt }).from(wallets).where(and(eq(wallets.userId, playerId), eq(wallets.currency, POINTS_CURRENCY)));
  const them = alias(user, "them");
  const [row] = await db
    .select({
      id: agentOperations.id, points: agentOperations.points, moneyMinor: agentOperations.moneyMinor, currency: agentOperations.currency,
      secret: agentOperations.secret, code: agents.code, town: agents.town, place: agents.place,
      name: sql<string>`coalesce(${profiles.username}, ${them.name})`, image: them.image,
    })
    .from(agentOperations)
    .innerJoin(agents, eq(agents.userId, agentOperations.agentId))
    .innerJoin(them, eq(them.id, agentOperations.agentId))
    .leftJoin(profiles, eq(profiles.userId, agentOperations.agentId))
    .where(
      and(eq(agentOperations.playerId, playerId), eq(agentOperations.status, "pending"), eq(agents.status, "active"), sql`${agentOperations.expiresAt} > ${new Date().toISOString()}::timestamp`),
    )
    .orderBy(desc(agentOperations.createdAt))
    .limit(1);
  // The rules first: the number is only read by someone who knows what it does.
  return row ? { ...row, secret: wallet?.rules ? row.secret : null } : null;
}
export type PlayerRequest = NonNullable<Awaited<ReturnType<typeof getRequestForPlayer>>>;

/** Where an operation of this player is: the screen waits for « done ». */
export async function getOperationOfPlayer(id: string, playerId: string) {
  const [row] = await db
    .select({ status: agentOperations.status, expiresAt: agentOperations.expiresAt })
    .from(agentOperations)
    .where(and(eq(agentOperations.id, id), eq(agentOperations.playerId, playerId)));
  if (!row) return "cancelled" as const;
  return row.status === "pending" && row.expiresAt && row.expiresAt <= new Date() ? ("cancelled" as const) : row.status;
}
