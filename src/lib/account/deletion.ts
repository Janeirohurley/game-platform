/**
 * Deleting an account, in two steps.
 *
 *  1. Asked: only a date is written and every device is signed out. The
 *     points stay where they are. Signing in again cancels it.
 *  2. After LEGAL.deletionDays, the account is emptied. The row of `user`
 *     stays: its matches and its movements of points must keep adding up.
 *
 * Both steps and the way back take the lock of the `user` row, so a player
 * who comes back at the last second either keeps everything or comes after.
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq, gt, inArray, isNotNull, isNull, like, lte, ne, notInArray, or, sql } from "drizzle-orm";

import { agentAtWork, forgetAgent } from "@/lib/agents/agents";
import { db } from "@/lib/db";
import { account, session, user, verification } from "@/lib/db/schema/auth";
import { matchStakeHolds, matchStakes } from "@/lib/db/schema/match-stakes";
import { depositRequests, withdrawalRequests } from "@/lib/db/schema/points";
import { gameStats, profiles, userAchievements } from "@/lib/db/schema/profiles";
import { referralCodes } from "@/lib/db/schema/referrals";
import { ledgerEntries, wallets } from "@/lib/db/schema/wallet";
import { LEGAL } from "@/lib/legal";
import { postInternalMovementInTx, type DbTx } from "@/lib/wallet/engine";
import { fromSitePosting, invert, toAmount } from "@/lib/wallet/ledger";

const DAY_MS = 86_400_000;
const LINK_MS = 60 * 60_000;
const NEXT_MAIL_MS = 60_000;

/** The name of an emptied account, in the matches of the others. */
export const DELETED_NAME = "Joueur supprimé";

export type Refusal = "seated" | "match" | "withdrawal" | "deposit" | "agent" | "last-admin" | "gone";

/** What the player reads, then what an administrator reads. */
export const REFUSALS: Record<Refusal, [player: string, admin: string]> = {
  seated: [
    "Tu as encore une place à une table. Quitte-la, puis recommence.",
    "Ce joueur a encore une place à une table. Attends la fin de sa partie.",
  ],
  match: [
    "Ta partie payante n’est pas finie. Attends la fin, puis recommence.",
    "Ce joueur a une partie payante pas finie. Attends la fin.",
  ],
  withdrawal: [
    "Ta demande de retrait n’est pas finie. Attends la réponse ou le paiement, puis recommence.",
    "Ce joueur a une demande de retrait pas finie. Règle-la d’abord.",
  ],
  deposit: [
    "Ton achat de points n’est pas fini. Attends la réponse ou annule-le, puis recommence.",
    "Ce joueur a un achat de points à vérifier. Réponds-y d’abord.",
  ],
  agent: [
    "Ton compte agent est en service. Rends d’abord tes points au bureau et demande au système de l’arrêter.",
    "Cet agent est en service. Règle ses points et ses commissions, puis suspends-le.",
  ],
  "last-admin": [
    "Tu es le dernier admin. Donne d’abord ce rôle à quelqu’un d’autre.",
    "C’est le dernier admin. Donne d’abord ce rôle à quelqu’un d’autre.",
  ],
  gone: ["Ce compte n’existe plus.", "Ce compte n’existe plus."],
};

export type DeletionResult = { until: Date } | { refused: Refusal };

/** The day the account is emptied. */
export const deletionDay = (askedAt: Date) => new Date(askedAt.getTime() + LEGAL.deletionDays * DAY_MS);

/** Whole days before that, never under zero. */
export const daysLeft = (askedAt: Date, now = new Date()) =>
  Math.max(0, Math.ceil((deletionDay(askedAt).getTime() - now.getTime()) / DAY_MS));

/**
 * The wallets first, as a payment or a withdrawal does: whatever is being
 * paid now is finished, and seen, before we look.
 */
async function lock(tx: DbTx, userId: string, ...conditions: Parameters<typeof and>) {
  const owned = await tx.select().from(wallets).where(eq(wallets.userId, userId)).orderBy(wallets.id).for("update");
  const [row] = await tx
    .select()
    .from(user)
    .where(and(eq(user.id, userId), isNull(user.deletedAt), ...conditions))
    .for("no key update");
  return row && { row, wallets: owned };
}

async function refusalOf(tx: DbTx, { id, role }: typeof user.$inferSelect): Promise<Refusal | null> {
  const [hold] = await tx
    .select({ id: matchStakes.id })
    .from(matchStakeHolds)
    .innerJoin(matchStakes, eq(matchStakes.id, matchStakeHolds.matchStakeId))
    .where(
      and(
        eq(matchStakeHolds.userId, id),
        ne(matchStakeHolds.status, "released"),
        notInArray(matchStakes.status, ["settled", "void"]),
      ),
    )
    .limit(1);
  if (hold) return "match";

  const [withdrawal] = await tx
    .select({ id: withdrawalRequests.id })
    .from(withdrawalRequests)
    .where(and(eq(withdrawalRequests.userId, id), inArray(withdrawalRequests.status, ["pending", "approved"])))
    .limit(1);
  if (withdrawal) return "withdrawal";

  const buying = await tx.$count(depositRequests, and(eq(depositRequests.userId, id), eq(depositRequests.status, "pending")));
  if (buying) return "deposit";
  if (await agentAtWork(tx, id)) return "agent";

  if (role === "admin") {
    // Two admins leaving together must not both count on the other one.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('last-admin'))`);
    const [other] = await tx
      .select({ id: user.id })
      .from(user)
      .where(
        and(
          eq(user.role, "admin"),
          ne(user.id, id),
          isNull(user.deletedAt),
          isNull(user.deletionRequestedAt),
          or(eq(user.banned, false), lte(user.banExpires, new Date())),
        ),
      )
      .limit(1);
    if (!other) return "last-admin";
  }
  return null;
}

async function ask(tx: DbTx, userId: string): Promise<DeletionResult> {
  const found = await lock(tx, userId, eq(user.isBot, false));
  if (!found) return { refused: "gone" };
  const refused = await refusalOf(tx, found.row);
  if (refused) return { refused };

  // Asked again while it waits: the first date stays.
  const askedAt = found.row.deletionRequestedAt ?? new Date();
  await tx.update(user).set({ deletionRequestedAt: askedAt }).where(eq(user.id, userId));
  await tx.delete(session).where(eq(session.userId, userId));
  await tx.delete(verification).where(ownLinks(userId));
  return { until: deletionDay(askedAt) };
}

/** Puts the account in the waiting list, for an administrator. */
export const requestDeletion = (userId: string) => db.transaction((tx) => ask(tx, userId));

// ---------------------------------------------------------------------------
// The link of the mail: only its hash is kept.
// ---------------------------------------------------------------------------

const LINK = "delete-account:";
const linkId = (token: string) => LINK + createHash("sha256").update(token).digest("hex");
const ownLinks = (userId: string) => and(like(verification.identifier, `${LINK}%`), eq(verification.value, userId));

/** What stops this player now, before a mail is sent. */
export const checkDeletion = (userId: string) =>
  db.transaction(async (tx) => {
    const found = await lock(tx, userId, eq(user.isBot, false));
    return found ? refusalOf(tx, found.row) : "gone";
  });

/** The secret of a new link, which replaces the one before. Null: one was just sent. */
export async function createDeletionLink(userId: string): Promise<string | null> {
  return db.transaction(async (tx) => {
    await lock(tx, userId);
    const fresh = gt(verification.expiresAt, new Date(Date.now() + LINK_MS - NEXT_MAIL_MS));
    const [last] = await tx.select().from(verification).where(and(ownLinks(userId), fresh));
    if (last) return null;
    await tx.delete(verification).where(ownLinks(userId));
    const token = randomBytes(32).toString("base64url");
    await tx.insert(verification).values({
      id: randomUUID(),
      identifier: linkId(token),
      value: userId,
      expiresAt: new Date(Date.now() + LINK_MS),
    });
    return token;
  });
}

export const dropDeletionLinks = (userId: string) => db.delete(verification).where(ownLinks(userId));

/** Whose link this is. Null: too old, used, or never sent. */
export async function readDeletionLink(token: string): Promise<string | null> {
  const [link] = await db
    .select({ userId: verification.value })
    .from(verification)
    .where(and(eq(verification.identifier, linkId(token)), gt(verification.expiresAt, new Date())));
  return link?.userId ?? null;
}

/** A refusal keeps the link: it works again once the match is over. Null: the link is dead. */
export async function confirmDeletion(token: string): Promise<DeletionResult | null> {
  return db.transaction(async (tx) => {
    const [link] = await tx
      .select({ userId: verification.value })
      .from(verification)
      .where(and(eq(verification.identifier, linkId(token)), gt(verification.expiresAt, new Date())))
      .for("update");
    return link ? ask(tx, link.userId) : null;
  });
}

// ---------------------------------------------------------------------------
// Coming back, or not
// ---------------------------------------------------------------------------

/** The player signs in: the account is kept. True when it was going to be deleted. */
export async function keepAccount(userId: string): Promise<boolean> {
  const kept = await db
    .update(user)
    .set({ deletionRequestedAt: null })
    .where(and(eq(user.id, userId), isNotNull(user.deletionRequestedAt), isNull(user.deletedAt)))
    .returning({ id: user.id });
  return kept.length > 0;
}

/**
 * THE CHOICE OF THE OWNER: the points nobody came back for go to the account
 * of the site. To change it, change only this function.
 */
async function moveLeftPoints(tx: DbTx, wallet: typeof wallets.$inferSelect, amountMinor: number) {
  await postInternalMovementInTx(tx, {
    type: "adjustment",
    walletId: wallet.id,
    currency: wallet.currency,
    posting: invert(fromSitePosting({ walletId: wallet.id, amountMinor })),
    idempotencyKey: `account-deleted:${wallet.id}`,
    metadata: { kind: "account_deleted", direction: "debit", reason: "Compte supprimé" },
  });
}

/** True when it was emptied now; false when it is too early, kept, or already done. */
export async function emptyAccount(userId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const due = lte(user.deletionRequestedAt, new Date(Date.now() - LEGAL.deletionDays * DAY_MS));
    const found = await lock(tx, userId, due);
    // Something started since, like a withdrawal: it waits for the end of it.
    if (!found || (await refusalOf(tx, found.row))) return false;

    for (const wallet of found.wallets) {
      const [{ total }] = await tx
        .select({ total: sql<string>`coalesce(sum(${ledgerEntries.amountMinor}), 0)::bigint` })
        .from(ledgerEntries)
        .where(eq(ledgerEntries.walletId, wallet.id));
      const left = toAmount(total);
      if (left > 0) await moveLeftPoints(tx, wallet, left);
    }

    const { email } = found.row;
    await tx.delete(session).where(eq(session.userId, userId));
    await tx.delete(account).where(eq(account.userId, userId));
    await tx.delete(verification).where(
      or(
        eq(verification.value, userId),
        eq(verification.identifier, email),
        // A sign-in link keeps the address inside its JSON.
        sql`strpos(${verification.value}, ${JSON.stringify(email)}) > 0`,
      ),
    );
    await tx.delete(userAchievements).where(eq(userAchievements.userId, userId));
    await tx.delete(gameStats).where(eq(gameStats.userId, userId));
    await tx.delete(profiles).where(eq(profiles.userId, userId));
    await tx.delete(referralCodes).where(eq(referralCodes.userId, userId));
    await tx.update(withdrawalRequests).set({ userNote: null }).where(eq(withdrawalRequests.userId, userId));
    await tx.update(depositRequests).set({ payerNumber: null }).where(eq(depositRequests.userId, userId));
    await forgetAgent(tx, userId);
    await tx
      .update(user)
      .set({
        name: DELETED_NAME,
        email: `${userId}@supprime.invalid`,
        emailVerified: false,
        image: null,
        role: "user",
        deletedAt: new Date(),
      })
      .where(eq(user.id, userId));
    return true;
  });
}

/** Called every minute by the check of the game server. Run twice, it does nothing more. */
export async function emptyDueAccounts(): Promise<void> {
  const due = await db
    .select({ id: user.id })
    .from(user)
    .where(
      and(
        isNull(user.deletedAt),
        lte(user.deletionRequestedAt, new Date(Date.now() - LEGAL.deletionDays * DAY_MS)),
      ),
    );
  for (const { id } of due) {
    // One stuck account must not hide the others.
    await emptyAccount(id).catch((error) => console.error("[account] not emptied:", id, error));
  }
}
