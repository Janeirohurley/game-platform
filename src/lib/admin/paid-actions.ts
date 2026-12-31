"use server";

import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { count, points } from "@/components/wallet/wallet-shared";
import { db } from "@/lib/db";
import { matchStakeHolds } from "@/lib/db/schema/match-stakes";
import { rakeText } from "@/lib/games/paid";
import { notify } from "@/lib/mails/notify";
import { paidSettingsSchema } from "@/lib/validation/wallet";
import { closeWaitingPaidMatches, voidPaidMatch } from "@/lib/wallet/paid-matches";
import { paidChoicesLeft, updatePaidSettings, type PaidSettings } from "@/lib/wallet/settings";
import { writeAuditLog } from "./audit";
import { adminMessage } from "./messages";
import { getPaidMatch } from "./paid-queries";
import type { AdminActionResult } from "./points-actions";
import { askPaidCheck } from "./realtime-rooms";
import { requireAdminSession } from "./session";

/** Every rule in words, as the journal says it. Null: not chosen. */
const RULES: [what: string, say: (settings: PaidSettings) => string | null][] = [
  ["la part du site", ({ paidRakeBps: rake }) => (rake === null ? null : `${rakeText(rake)} %`)],
  ["le temps pour revenir", ({ paidReturnSeconds: s }) => (s === null ? null : s === 30 ? "30 secondes" : "2 minutes")],
  ["l’entrée la plus petite", ({ minStakePoints }) => count(minStakePoints)],
  ["l’entrée la plus grande", ({ maxStakePoints }) => count(maxStakePoints)],
  ["les choix rapides", ({ paidQuickPrices: quick }) => (quick?.length ? quick.map(count).join(", ") : null)],
];

export async function updatePaidSettingsAction(input: unknown): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const actor = { id: session.user.id, email: session.user.email };
  try {
    const values = paidSettingsSchema.parse(input);
    if (values.paidOpen && paidChoicesLeft(values) > 0) {
      const message = "Fais tes 2 choix avant d’ouvrir.";
      await writeAuditLog({ action: "paid.open", status: "error", actor, errorMessage: message });
      return { ok: false, message };
    }
    const { before, after } = await updatePaidSettings({
      ...values,
      paidQuickPrices: values.paidQuickPrices.length > 0 ? values.paidQuickPrices : null,
      updatedBy: session.user.id,
    });
    for (const [what, say] of RULES) {
      const [old, now] = [say(before), say(after)];
      if (old !== now) {
        await writeAuditLog({ action: "paid.settings", status: "ok", actor, details: { what, before: old, after: now ?? "rien" } });
      }
    }
    if (before.paidOpen !== after.paidOpen) {
      await writeAuditLog({ action: after.paidOpen ? "paid.open" : "paid.close", status: "ok", actor });
    }
    // Each time it is saved closed: a first try may have stopped half way.
    const closed = after.paidOpen ? 0 : await closeWaitingPaidMatches();
    // The game server also learns here whether prices show.
    if (closed > 0 || before.paidOpen !== after.paidOpen) await askPaidCheck();

    for (const path of ["/admin/settings", "/admin/audit", "/admin/matches/payantes", "/wallet"]) revalidatePath(path);
    return {
      ok: true,
      message: `Enregistré. Les parties payantes sont ${after.paidOpen ? "ouvertes" : "fermées"}.`,
    };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({ action: "paid.settings", status: "error", actor, errorMessage: message });
    return { ok: false, message };
  }
}

/** The only action on a match: a stuck one gives every entry back. Nobody is made the winner. */
export async function refundPaidMatchAction(id: unknown, why: unknown): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = { action: "paid.refund", actor: { id: session.user.id, email: session.user.email } };
  let details: Record<string, unknown> | undefined;
  try {
    const reason = z.string().trim().min(3).max(240).parse(why);
    const match = await getPaidMatch(z.string().max(64).parse(id));
    if (!match) return { ok: false, message: "C’est introuvable. Actualise la page." };
    details = { number: match.number, reason, stakeId: match.id, roomId: match.roomId };
    const held = await db
      .select({ userId: matchStakeHolds.userId })
      .from(matchStakeHolds)
      .where(and(eq(matchStakeHolds.matchStakeId, match.id), eq(matchStakeHolds.status, "held")));
    if (!match.stuck || !(await voidPaidMatch(match.roomId, "admin"))) {
      const message = "Cette partie n’est pas bloquée. Actualise la page.";
      await writeAuditLog({ ...audit, status: "error", errorMessage: message, details });
      return { ok: false, message };
    }
    await writeAuditLog({ ...audit, status: "ok", details });
    for (const { userId } of held) notify("paid.refund", userId, { reason });
    await askPaidCheck();
    for (const path of ["/admin/matches/payantes", "/admin/transactions", "/admin/audit"]) revalidatePath(path);
    return { ok: true, message: `C’est rendu : ${points(match.pot)}.` };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({ ...audit, status: "error", errorMessage: message, details });
    return { ok: false, message };
  }
}
