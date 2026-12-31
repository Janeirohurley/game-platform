/**
 * Purchases paid outside the site: the player says « J'ai payé », an
 * administrator looks for the money, then the points move.
 *
 *  - the price and the points are fixed when the request is sent;
 *  - one payment reference buys once, with or without its dots and dashes;
 *  - receiving sells the points and writes the money in ONE transaction,
 *    with the request locked: two clicks give the points once.
 */
import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { agents } from "@/lib/db/schema/agents";
import { user } from "@/lib/db/schema/auth";
import { depositRequests } from "@/lib/db/schema/points";
import { profiles } from "@/lib/db/schema/profiles";
import { wallets } from "@/lib/db/schema/wallet";
import { recordCash } from "./cash";
import { postInternalMovementInTx, type DbTx } from "./engine";
import { refuseOwn, WalletError } from "./errors";
import { fromSitePosting } from "./ledger";
import { POINTS_CURRENCY, type DepositStatus } from "./points-types";
import { pointsFor } from "./prices";
import { getWalletSettings } from "./settings";
import { assertWalletOperable, ensureWallet } from "./wallet";

export type DepositRow = typeof depositRequests.$inferSelect;

export async function createDeposit(input: {
  userId: string;
  moneyMinor: number;
  currency: string;
  points: number;
  reference: string;
  /** Null: the agent brings the money to the office. */
  payerNumber: string | null;
  idempotencyKey: string;
}): Promise<{ duplicate: boolean }> {
  const [wallet, settings] = await Promise.all([ensureWallet(input.userId, POINTS_CURRENCY), getWalletSettings()]);
  const idempotencyKey = `deposit:${input.userId}:${input.idempotencyKey}`;

  return db.transaction(async (tx) => {
    // One request of this player at a time, and never during the deletion of the account.
    const [locked] = await tx.select().from(wallets).where(eq(wallets.id, wallet.id)).for("update");
    const sent = await tx.$count(depositRequests, eq(depositRequests.idempotencyKey, idempotencyKey));
    if (sent) return { duplicate: true };
    assertWalletOperable(locked);

    if (input.currency !== settings.currency || pointsFor(input.moneyMinor, settings.buyMinorPerPoint) !== input.points) {
      throw new WalletError("invalid_state", "The price changed.", { deposit: "price" });
    }
    // « AB.12 » and « AB12 » are one payment: the unique index compares the text only.
    const plain = input.reference.replace(/[^A-Z0-9]/g, "");
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`deposit-reference:${plain}`}))`);
    const used = await tx.$count(
      depositRequests,
      and(sql`regexp_replace(${depositRequests.reference}, '[^A-Z0-9]', '', 'g') = ${plain}`, inArray(depositRequests.status, ["pending", "received"])),
    );
    const written = used ? [] : await tx
      .insert(depositRequests)
      .values({
        id: randomUUID(),
        userId: input.userId,
        amountMinor: input.points,
        moneyMinor: input.moneyMinor,
        moneyCurrency: settings.currency,
        reference: input.reference,
        payerNumber: input.payerNumber,
        idempotencyKey,
      })
      .onConflictDoNothing()
      .returning({ id: depositRequests.id });
    if (!written.length) {
      throw new WalletError("invalid_state", "This reference was already used.", { deposit: "reference" });
    }
    return { duplicate: false };
  });
}

/** The purchases of one player, newest first, without who answered. */
export async function listDepositsForUser(userId: string) {
  return db
    .select({
      id: depositRequests.id,
      amountMinor: depositRequests.amountMinor,
      moneyMinor: depositRequests.moneyMinor,
      moneyCurrency: depositRequests.moneyCurrency,
      reference: depositRequests.reference,
      status: depositRequests.status,
      adminNote: depositRequests.adminNote,
      createdAt: depositRequests.createdAt,
    })
    .from(depositRequests)
    .where(eq(depositRequests.userId, userId))
    .orderBy(desc(depositRequests.createdAt))
    .limit(50);
}

async function lockDeposit(tx: DbTx, id: string, userId?: string): Promise<DepositRow> {
  const [deposit] = await tx
    .select()
    .from(depositRequests)
    .where(and(eq(depositRequests.id, id), userId === undefined ? undefined : eq(depositRequests.userId, userId)))
    .for("update");
  if (!deposit) throw new WalletError("not_found", "Purchase not found.");
  return deposit;
}

/** The first answer wins; the same answer twice changes nothing. */
function isDone(deposit: DepositRow, wanted: DepositStatus): boolean {
  if (deposit.status === wanted) return true;
  if (deposit.status !== "pending") throw new WalletError("invalid_state", `This purchase is ${deposit.status}.`);
  return false;
}

/** The player changes their mind, as long as nobody answered. */
export async function cancelDeposit(id: string, userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const deposit = await lockDeposit(tx, id, userId);
    if (isDone(deposit, "cancelled")) return;
    await tx.update(depositRequests).set({ status: "cancelled" }).where(eq(depositRequests.id, id));
  });
}

/** The money is there: the points leave the account of the site for the player. */
export async function receiveDeposit(id: string, adminId: string): Promise<{ deposit: DepositRow; duplicate: boolean }> {
  return db.transaction(async (tx) => {
    const deposit = await lockDeposit(tx, id);
    if (isDone(deposit, "received")) return { deposit, duplicate: true };
    refuseOwn(adminId, deposit.userId);

    const [wallet] = await tx
      .select({ id: wallets.id })
      .from(wallets)
      .where(and(eq(wallets.userId, deposit.userId), eq(wallets.currency, POINTS_CURRENCY)));
    if (!wallet) throw new WalletError("not_found", "Wallet not found.");

    const key = `deposit:${id}`;
    const reason = `Achat, réf. ${deposit.reference}`;
    const { transaction } = await postInternalMovementInTx(tx, {
      type: "adjustment",
      walletId: wallet.id,
      currency: POINTS_CURRENCY,
      posting: fromSitePosting({ walletId: wallet.id, amountMinor: deposit.amountMinor }),
      idempotencyKey: key,
      metadata: { reason, adminId, direction: "credit", kind: "sale", depositRequestId: id },
      evenFrozen: true,
    });
    await recordCash(tx, {
      kind: "sale",
      amountMinor: deposit.moneyMinor,
      currency: deposit.moneyCurrency,
      reason,
      adminId,
      idempotencyKey: key,
      transactionId: transaction.id,
    });
    await tx
      .update(depositRequests)
      .set({ status: "received", transactionId: transaction.id, decidedBy: adminId, decidedAt: new Date() })
      .where(eq(depositRequests.id, id));
    return { deposit, duplicate: false };
  });
}

/** No money came with this reference. No point moved, none is given back. */
export async function refuseDeposit(id: string, adminId: string, reason: string): Promise<{ deposit: DepositRow; duplicate: boolean }> {
  return db.transaction(async (tx) => {
    const deposit = await lockDeposit(tx, id);
    if (isDone(deposit, "refused")) return { deposit, duplicate: true };
    await tx
      .update(depositRequests)
      .set({ status: "refused", adminNote: reason, decidedBy: adminId, decidedAt: new Date() })
      .where(eq(depositRequests.id, id));
    return { deposit, duplicate: false };
  });
}

/** One page for the administrator: what waits first, the oldest first. */
export async function listDepositsAdmin({ status, page, pageSize }: { status?: DepositStatus; page: number; pageSize: number }) {
  const waiting = eq(depositRequests.status, "pending");
  return db
    .select({ deposit: depositRequests, userName: user.name, userImage: user.image, gamerTag: profiles.username, agentCode: agents.code })
    .from(depositRequests)
    .innerJoin(user, eq(user.id, depositRequests.userId))
    .leftJoin(profiles, eq(profiles.userId, depositRequests.userId))
    .leftJoin(agents, eq(agents.userId, depositRequests.userId))
    .where(status && eq(depositRequests.status, status))
    .orderBy(
      sql`case when ${waiting} then 0 else 1 end`,
      sql`case when ${waiting} then ${depositRequests.createdAt} end`,
      desc(depositRequests.createdAt),
    )
    .limit(pageSize)
    .offset((page - 1) * pageSize);
}

/** How many, and how much money, for each status and currency. */
export async function sumDeposits(receivedSince?: Date) {
  return db
    .select({
      status: depositRequests.status,
      currency: depositRequests.moneyCurrency,
      count: sql<number>`count(*)::int`,
      moneyMinor: sql<number>`sum(${depositRequests.moneyMinor})::float8`,
    })
    .from(depositRequests)
    .where(receivedSince && and(eq(depositRequests.status, "received"), gte(depositRequests.decidedAt, receivedSince)))
    .groupBy(depositRequests.status, depositRequests.moneyCurrency);
}

export const countDepositsToCheck = () => db.$count(depositRequests, eq(depositRequests.status, "pending"));
