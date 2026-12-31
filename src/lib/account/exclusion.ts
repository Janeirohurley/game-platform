import "server-only";

/**
 * Excluding an account: a false or dangerous one, and not at its own request.
 *
 *  1. At once, in one transaction: it cannot come in, its points are blocked,
 *     its address cannot sign up again.
 *  2. Then, as many times as needed: its seat, its withdrawals, its points.
 *     Each step writes its date, so a server which does not answer now is
 *     asked again a minute later.
 *
 * Until it is erased, everything can be lifted.
 */
import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, or } from "drizzle-orm";

import { count } from "@/components/wallet/wallet-shared";
import { givesOf, type GiveBack } from "@/lib/admin/dossier";
import { getAccount, getLiveStakes, getRelations, getSignals, getWaitingWithdrawals, type RelationRow } from "@/lib/admin/dossier-queries";
import { removeFromTable } from "@/lib/admin/realtime-rooms";
import { forgetPending } from "@/lib/agents/agents";
import { db } from "@/lib/db";
import { blockedAddresses, exclusions } from "@/lib/db/schema/account-file";
import { agents } from "@/lib/db/schema/agents";
import { session, user } from "@/lib/db/schema/auth";
import { reports } from "@/lib/db/schema/reports";
import { wallets } from "@/lib/db/schema/wallet";
import { lockSiteAccount, postInternalMovementInTx, type DbTx } from "@/lib/wallet/engine";
import { fromSitePosting, invert } from "@/lib/wallet/ledger";
import { POINTS_CURRENCY } from "@/lib/wallet/points-types";
import { ensureWallet } from "@/lib/wallet/wallet";
import { rejectWithdrawalRequest } from "@/lib/wallet/withdrawal-requests";
import { addressFingerprint } from "./blocked-address";
import { keepOpenConnections } from "./connections";
import { dropLinks, eraseAccount, leftIn, lock, refusalOf, REFUSALS } from "./deletion";

export type Exclusion = typeof exclusions.$inferSelect;
/** A sentence for the administrator, or nothing: it is done. */
type Refused = string | null;

const GONE = "Ce compte n’existe plus.";

/** Two accounts of the same person: giving them the points gives nothing back. */
export const isTied = ({ linked, invited, gone }: Pick<RelationRow, "linked" | "invited" | "gone">) => linked || invited || gone;

/** Who lost points to this account, and how many are not given back yet. */
export async function getOwed(userId: string) {
  const { rows } = await getRelations(userId);
  return rows
    .filter(({ took, gone }) => took > 0 && !gone)
    .map(({ userId: id, name, won, took, ...row }) => ({ userId: id, name, won, amount: took, tied: isTied(row) }));
}

export async function excludeAccount(input: {
  userId: string;
  adminId: string;
  kind: string;
  reason: string;
  withdrawal: Exclusion["withdrawal"];
  points: Exclusion["points"];
  pointsTo: string[];
}): Promise<{ refused: string } | { id: string; facts: string[]; again: boolean }> {
  const { userId, adminId, kind, reason, withdrawal, points, pointsTo } = input;
  const account = await getAccount(userId);
  if (!account || account.user.deletedAt) return { refused: GONE };
  const facts = (await getSignals(account)).filter(({ warn }) => warn).map(({ title }) => title);
  await ensureWallet(userId, POINTS_CURRENCY);

  return db.transaction(async (tx) => {
    const found = await lock(tx, userId, eq(user.isBot, false));
    if (!found) return { refused: GONE };
    const { row } = found;
    // The same press twice, or two administrators together: excluded once.
    const [open] = await tx.select().from(exclusions).where(and(eq(exclusions.userId, userId), isNull(exclusions.liftedAt)));
    if (open) return { id: open.id, facts: open.facts, again: true };
    if (row.role === "admin") return { refused: "Retire d’abord son rôle admin." };

    const now = new Date();
    await tx
      .update(user)
      .set({ excludedAt: now, banned: true, banReason: reason, banExpires: null, deletionRequestedAt: null })
      .where(eq(user.id, userId));
    await tx.update(wallets).set({ status: "frozen", frozenReason: "Compte exclu" }).where(eq(wallets.userId, userId));

    // Their sessions prove « même connexion »: their lines stay in the file.
    await keepOpenConnections(userId, tx);
    await tx.delete(session).where(eq(session.userId, userId));
    await dropLinks(tx, row);
    await tx
      .insert(blockedAddresses)
      .values({ fingerprint: addressFingerprint(row.email), userId })
      .onConflictDoUpdate({ target: blockedAddresses.fingerprint, set: { userId } });

    await tx
      .update(reports)
      .set({ status: "closed", decision: "disabled", decidedBy: adminId, decidedAt: now })
      .where(and(eq(reports.reportedId, userId), eq(reports.status, "open")));
    await tx
      .update(agents)
      .set({ status: "suspended", adminNote: "Compte exclu", decidedBy: adminId, decidedAt: now })
      .where(and(eq(agents.userId, userId), eq(agents.status, "active")));
    await tx
      .update(agents)
      .set({ status: "refused", adminNote: "Compte exclu", decidedBy: adminId, decidedAt: now })
      .where(and(eq(agents.userId, userId), eq(agents.status, "pending")));
    await forgetPending(tx, userId);

    const id = randomUUID();
    await tx.insert(exclusions).values({ id, userId, kind, reason, facts, adminId, withdrawal, points, pointsTo });
    return { id, facts, again: false };
  });
}

/** What is not done yet, in words; empty: everything is. */
export async function finishExclusion(id: string): Promise<string[]> {
  const [exclusion] = await db.select().from(exclusions).where(and(eq(exclusions.id, id), isNull(exclusions.liftedAt)));
  if (!exclusion) return [];
  const { userId, adminId } = exclusion;
  const done = (step: "seatDoneAt" | "withdrawalDoneAt" | "pointsDoneAt", tx: Pick<typeof db, "update"> = db) =>
    tx.update(exclusions).set({ [step]: new Date() }).where(and(eq(exclusions.id, id), isNull(exclusions[step])));

  if (!exclusion.seatDoneAt) {
    if (!(await removeFromTable(userId))) return ["Le serveur de jeu ne répond pas : il n’est pas encore sorti de sa table."];
    await done("seatDoneAt");
  }

  if (!exclusion.withdrawalDoneAt) {
    if (exclusion.withdrawal === "refuse") {
      for (const { id: requestId } of await getWaitingWithdrawals(userId)) {
        try {
          await rejectWithdrawalRequest({ requestId, adminId, reason: "Compte exclu" });
        } catch (error) {
          console.error("[exclusion] withdrawal:", requestId, error);
          return ["Son retrait n’est pas encore refusé. Regarde dans « Retraits » : un autre admin l’a peut-être accepté."];
        }
      }
    }
    await done("withdrawalDoneAt");
  }

  if (!exclusion.pointsDoneAt) {
    if (exclusion.points !== "keep") {
      // The game server tells the site a moment after: an entry given back must be there.
      if ((await getLiveStakes(userId)).length) return ["Sa place payée n’est pas encore réglée. Ses points bougeront juste après."];
      const owed = exclusion.points === "players" ? await getOwed(userId) : [];
      const moved = await db.transaction(async (tx) => {
        const [again] = await tx.select().from(exclusions).where(eq(exclusions.id, id)).for("update");
        if (again.pointsDoneAt || again.liftedAt) return true;
        const ok = await movePoints(tx, {
          userId,
          adminId,
          owed,
          to: exclusion.points === "players" ? exclusion.pointsTo : [],
          rest: exclusion.points === "site" ? "Compte exclu" : null,
          key: `exclusion:${id}`,
          exclusionId: id,
        });
        if (ok) await done("pointsDoneAt", tx);
        return ok;
      });
      if (!moved) return ["Il n’a plus assez de points pour les rendre tous. Ils restent bloqués."];
    } else await done("pointsDoneAt");
  }
  return [];
}

/** Called every minute: a step which could not be done is tried again. */
export async function finishExclusions(): Promise<void> {
  const open = await db
    .select({ id: exclusions.id })
    .from(exclusions)
    .innerJoin(user, eq(user.id, exclusions.userId))
    .where(
      and(
        isNull(exclusions.liftedAt),
        isNull(user.deletedAt),
        or(isNull(exclusions.seatDoneAt), isNull(exclusions.withdrawalDoneAt), isNull(exclusions.pointsDoneAt)),
      ),
    );
  for (const { id } of open) await finishExclusion(id).catch((error) => console.error("[exclusion] not finished:", id, error));
}

/**
 * To the players who lost against it, then what is left to the site when
 * `rest` says why. False: there is not enough, and nothing moved.
 */
async function movePoints(
  tx: DbTx,
  { userId, adminId, owed, to, rest, key, exclusionId }: {
    userId: string;
    adminId: string;
    owed: (GiveBack & { name: string })[];
    to: string[];
    rest: string | null;
    key: string;
    exclusionId: string;
  },
): Promise<boolean> {
  // The site, then every wallet by id: the same order as everywhere.
  await lockSiteAccount(tx);
  const receivers = owed.filter((one) => to.includes(one.userId));
  for (const { userId: receiver } of receivers) await ensureWallet(receiver, POINTS_CURRENCY, tx);
  const locked = await tx
    .select()
    .from(wallets)
    .where(and(inArray(wallets.userId, [userId, ...receivers.map((one) => one.userId)]), eq(wallets.currency, POINTS_CURRENCY)))
    .orderBy(wallets.id)
    .for("update");
  const wallet = locked.find((one) => one.userId === userId);
  if (!wallet) return true;

  const balance = await leftIn(tx, wallet.id);
  const move = (walletId: string, amountMinor: number, taken: boolean, idempotencyKey: string, metadata: Record<string, unknown>) => {
    const posting = fromSitePosting({ walletId, amountMinor });
    return postInternalMovementInTx(tx, {
      type: "adjustment",
      walletId,
      currency: POINTS_CURRENCY,
      posting: taken ? invert(posting) : posting,
      idempotencyKey,
      metadata: { kind: "correction", direction: taken ? "debit" : "credit", adminId, exclusionId, ...metadata },
      evenFrozen: true,
    });
  };

  let left = balance;
  if (to.length) {
    const given = givesOf(balance, to, owed);
    if (!given) return false;
    for (const { userId: receiver, amount } of given.gives) {
      const { name } = receivers.find((one) => one.userId === receiver)!;
      await move(wallet.id, amount, true, `${key}:from:${receiver}`, { reason: `Rendus à ${name}`, to: receiver });
      await move(locked.find((one) => one.userId === receiver)!.id, amount, false, `${key}:to:${receiver}`, {
        reason: "Partie perdue contre un compte exclu",
      });
    }
    left = given.left;
  }
  if (rest && left > 0) await move(wallet.id, left, true, `${key}:rest`, { reason: rest });
  return true;
}

/** Made by mistake: they can come in again. Their points stay blocked until they are freed. */
export async function liftExclusion(userId: string, adminId: string, reason: string): Promise<Refused> {
  return db.transaction(async (tx) => {
    const found = await lock(tx, userId);
    if (!found) return GONE;
    const lifted = await tx
      .update(exclusions)
      .set({ liftedAt: new Date(), liftedBy: adminId, liftReason: reason })
      .where(and(eq(exclusions.userId, userId), isNull(exclusions.liftedAt)))
      .returning({ id: exclusions.id });
    if (!lifted.length) return "Ce compte n’est pas exclu. Actualise la page.";
    await tx.update(user).set({ excludedAt: null, banned: false, banReason: null, banExpires: null }).where(eq(user.id, userId));
    await tx.delete(blockedAddresses).where(eq(blockedAddresses.userId, userId));
    return null;
  });
}

/** For ever, without waiting. Only the movements, the matches and the fingerprint stay. */
export async function eraseExcluded(input: { userId: string; adminId: string; pointsTo: string[] }): Promise<Refused> {
  const { userId, adminId, pointsTo } = input;
  return db.transaction(async (tx) => {
    // First, as in finishExclusion: the two never give the same points back.
    const [exclusion] = await tx.select().from(exclusions).where(and(eq(exclusions.userId, userId), isNull(exclusions.liftedAt))).for("update");
    if (!exclusion) return "Exclus d’abord le compte.";
    if (!exclusion.seatDoneAt) return "Il n’est pas encore sorti de sa table. Réessaie dans une minute.";
    const owed = pointsTo.length ? await getOwed(userId) : [];
    // Before the wallets, as every movement which takes from the site.
    await lockSiteAccount(tx);
    const receivers = owed.filter((one) => pointsTo.includes(one.userId)).map((one) => one.userId);
    await tx
      .select({ id: wallets.id })
      .from(wallets)
      .where(inArray(wallets.userId, [userId, ...receivers]))
      .orderBy(wallets.id)
      .for("update");
    const found = await lock(tx, userId);
    if (!found) return GONE;
    const refused = await refusalOf(tx, found.row);
    if (refused) return REFUSALS[refused][1];

    const moved = await movePoints(tx, { userId, adminId, owed, to: pointsTo, rest: "Compte effacé", key: `erase:${exclusion.id}`, exclusionId: exclusion.id });
    if (!moved) return `Il n’a que ${count(await leftIn(tx, found.wallets.find(({ currency }) => currency === POINTS_CURRENCY)?.id ?? ""))} points : enlève quelqu’un.`;
    await eraseAccount(tx, found);
    return null;
  });
}
