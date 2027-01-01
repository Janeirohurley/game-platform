"use server";

/**
 * What an administrator does from the file of a player and nowhere else. The
 * rules of the house are in actions.ts: the role first, then the work, then a
 * line in the journal whatever happened.
 */
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { keepAccount } from "@/lib/account/deletion";
import { eraseExcluded, excludeAccount, finishExclusion, getOwed, liftExclusion } from "@/lib/account/exclusion";
import { db } from "@/lib/db";
import { adminNotes } from "@/lib/db/schema/account-file";
import { setFrozen } from "@/lib/wallet/freeze";
import type { AdminActionResult } from "./actions";
import { targetOf, writeAuditLog } from "./audit";
import { CATS, readPeriod, type PeriodKey } from "./dossier";
import {
  getAccount,
  getFigures,
  getLinked,
  getMovement,
  getPaidTogether,
  getRealMoney,
  getRelations,
  getSignals,
  getStake,
  getTotals,
  listMovements,
} from "./dossier-queries";
import { adminMessage } from "./messages";
import { removeFromTable } from "./realtime-rooms";
import { requireAdminSession } from "./session";

const id = z.string().min(1).max(64);
const reason = z.string().trim().min(3).max(240);
const people = z.array(id).max(500);

type Target = Awaited<ReturnType<typeof targetOf>>;
type Outcome = { ok: string; details?: Record<string, unknown> } | { refused: string } | { again: string };

/** One action on somebody else’s account: checked, done, and written down. */
async function act(
  action: string,
  userId: unknown,
  work: (target: Target, admin: { id: string }) => Promise<Outcome>,
  details?: Record<string, unknown>,
): Promise<AdminActionResult> {
  const { user: admin } = await requireAdminSession();
  const actor = { id: admin.id, email: admin.email };
  let target: Target | undefined;
  try {
    target = await targetOf(id.parse(userId));
    const outcome =
      target.userId === admin.id
        ? { refused: "C’est ton propre compte. Un autre administrateur doit le faire." }
        : target.isBot && action !== "account.note"
          ? { refused: "C’est un robot." }
          : await work(target, admin);
    if ("refused" in outcome) {
      await writeAuditLog({ action, status: "error", actor, target, details, errorMessage: outcome.refused });
      return { ok: false, message: outcome.refused };
    }
    // The same press twice: the journal already has its line.
    if ("ok" in outcome) await writeAuditLog({ action, status: "ok", actor, target, details: { ...details, ...outcome.details } });
    revalidatePath("/admin", "layout");
    return { ok: true, message: "ok" in outcome ? outcome.ok : outcome.again };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({ action, status: "error", actor, target, details, errorMessage: message });
    return { ok: false, message };
  }
}

export async function freezeAction(input: { userId: string; reason: string }): Promise<AdminActionResult> {
  const why = reason.safeParse(input?.reason);
  return act(
    "account.freeze",
    input?.userId,
    async ({ userId }) => {
      if (!why.success) return { refused: "Écris pourquoi." };
      await setFrozen(userId, why.data);
      return { ok: "Ses points sont bloqués." };
    },
    { reason: why.data },
  );
}

export async function unfreezeAction(userId: string): Promise<AdminActionResult> {
  return act("account.unfreeze", userId, async (target) => {
    await setFrozen(target.userId, null);
    return { ok: "Ses points sont libres." };
  });
}

/** The account was going to be emptied: it stays, with its points. */
export async function keepAccountAction(userId: string): Promise<AdminActionResult> {
  return act("account.keep", userId, async (target) =>
    (await keepAccount(target.userId, { event: false })) ? { ok: "Le compte reste." } : { refused: "Ce compte n’est plus à effacer. Actualise la page." },
  );
}

export async function noteAction(input: { userId: string; text: string }): Promise<AdminActionResult> {
  const note = z.string().trim().min(3).max(500).safeParse(input?.text);
  return act("account.note", input?.userId, async ({ userId }, admin) => {
    if (!note.success) return { refused: "Écris entre 3 et 500 lettres." };
    if (!(await getAccount(userId))) return { refused: "Ce compte n’existe plus." };
    await db.insert(adminNotes).values({ id: randomUUID(), userId, adminId: admin.id, text: note.data });
    return { ok: "La note est dans le dossier." };
  });
}

const excludeSchema = z.object({
  kind: z.enum(["Faux compte", "Plusieurs comptes", "Triche ou blocage", "Insultes ou menaces", "Autre"]),
  reason,
  withdrawal: z.enum(["refuse", "keep"]),
  points: z.enum(["keep", "players", "site"]),
  pointsTo: people,
  typed: z.string(),
});

export async function excludeAction(input: { userId: string } & z.input<typeof excludeSchema>): Promise<AdminActionResult> {
  const parsed = excludeSchema.safeParse(input);
  return act(
    "account.exclude",
    input?.userId,
    async ({ userId, name }, admin) => {
      if (!parsed.success) return { refused: "Ces informations ne vont pas. Vérifie-les." };
      const { typed, ...choices } = parsed.data;
      if (typed.trim() !== name) return { refused: `Écris ${name} pour confirmer.` };
      if (choices.points === "players") {
        const owed = await getOwed(userId);
        if (!choices.pointsTo.length || !choices.pointsTo.every((one) => owed.some((row) => row.userId === one))) {
          return { refused: "Choisis à qui rendre les points." };
        }
      }
      const result = await excludeAccount({ userId, adminId: admin.id, ...choices });
      if ("refused" in result) return result;
      // Already excluded whatever happens here: the clock tries again.
      const left = await finishExclusion(result.id).catch((error) => {
        console.error("[exclusion]", error);
        return ["La suite sera refaite dans une minute."];
      });
      const message = [`${name} est exclu.`, ...left].join(" ");
      return result.again ? { again: message } : { ok: message, details: { facts: result.facts } };
    },
    parsed.success ? { kind: parsed.data.kind, reason: parsed.data.reason, withdrawal: parsed.data.withdrawal, points: parsed.data.points } : undefined,
  );
}

/** The steps which could not be done: now, instead of in a minute. */
export async function finishExclusionAction(userId: string): Promise<AdminActionResult> {
  await requireAdminSession();
  try {
    const exclusion = (await getAccount(id.parse(userId)))?.exclusion;
    const left = exclusion ? await finishExclusion(exclusion.id) : [];
    revalidatePath("/admin", "layout");
    return left.length ? { ok: false, message: left.join(" ") } : { ok: true, message: "Tout est fait." };
  } catch (error) {
    return { ok: false, message: adminMessage(error) };
  }
}

export async function liftAction(input: { userId: string; reason: string }): Promise<AdminActionResult> {
  const why = reason.safeParse(input?.reason);
  return act(
    "account.lift",
    input?.userId,
    async ({ userId }, admin) => {
      if (!why.success) return { refused: "Écris pourquoi." };
      const refused = await liftExclusion(userId, admin.id, why.data);
      if (refused) return { refused };
      // No answer: the game server forgets it by itself after five minutes.
      await removeFromTable(userId, true);
      return { ok: "Il peut revenir." };
    },
    { reason: why.data },
  );
}

export async function eraseAction(input: { userId: string; pointsTo: string[]; typed: string }): Promise<AdminActionResult> {
  return act("account.erase", input?.userId, async ({ userId }, admin) => {
    if (input.typed !== "EFFACER") return { refused: "Écris EFFACER pour confirmer." };
    const refused = await eraseExcluded({ userId, adminId: admin.id, pointsTo: people.parse(input.pointsTo) });
    return refused ? { refused } : { ok: "Le compte est effacé." };
  });
}

// ---------------------------------------------------------------------------
// What a window reads when it opens
// ---------------------------------------------------------------------------

export async function readMovementAction(userId: string, entryId: string) {
  await requireAdminSession();
  const account = await getAccount(id.parse(userId));
  return account && getMovement(account.user.id, account.wallet?.id, id.parse(entryId));
}

export async function readStakeAction(stakeId: string) {
  await requireAdminSession();
  return getStake(id.parse(stakeId));
}

export async function readRelationAction(userId: string, otherId: string) {
  await requireAdminSession();
  const [me, other] = [id.parse(userId), id.parse(otherId)];
  const { rows } = await getRelations(me);
  const row = rows.find((one) => one.userId === other);
  return row ? { row, matches: await getPaidTogether(me, other) } : null;
}

/** Before excluding, erasing or answering a withdrawal. */
export async function readDecisionAction(userId: string) {
  await requireAdminSession();
  const account = await getAccount(id.parse(userId));
  if (!account) return null;
  const { user, wallet } = account;
  const [signals, linked, owed, totals, money] = await Promise.all([
    getSignals(account),
    getLinked(user.id),
    getOwed(user.id),
    getTotals(wallet?.id),
    getRealMoney(user.id, wallet?.id),
  ]);
  return {
    facts: signals.filter(({ warn }) => warn).map(({ title }) => title),
    linked: linked.length,
    owed,
    boughtPoints: totals.sale?.sum ?? 0,
    bought: money.bought,
  };
}

/** The filters of « Points », for the window of the export. */
export async function countMovementsAction(userId: string, filters: Record<string, string>) {
  await requireAdminSession();
  const account = await getAccount(id.parse(userId));
  if (!account) return 0;
  const period = readPeriod(filters.per as PeriodKey, String(filters.du ?? ""), String(filters.au ?? ""));
  const cats = CATS.filter(([cat]) => cat === filters.type).map(([cat]) => cat);
  const search = String(filters.q ?? "").slice(0, 120);
  if (!cats.length && !search) return (await getFigures(account.wallet?.id, period)).count;
  return (await listMovements(account.user.id, account.wallet?.id, { period, cats: cats.length ? cats : undefined, search, limit: 1 })).total;
}
