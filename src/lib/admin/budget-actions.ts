"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { points } from "@/components/wallet/wallet-shared";
import { db } from "@/lib/db";
import { walletSettings } from "@/lib/db/schema/points";
import { budgetAlertSchema, budgetRechargeSchema } from "@/lib/validation/wallet";
import { getBudget, rechargeBudget } from "@/lib/wallet/budget";
import { WALLET_SETTINGS_ID } from "@/lib/wallet/points-types";
import { getWalletSettings } from "@/lib/wallet/settings";
import { writeAuditLog } from "./audit";
import { adminMessage } from "./messages";
import type { AdminActionResult } from "./points-actions";
import { requireAdminSession } from "./session";

/** What the window of the points shows: the budget left, and the price of a point. */
export async function readBudgetAction() {
  await requireAdminSession();
  const [budget, { currency, buyMinorPerPoint }] = await Promise.all([getBudget(), getWalletSettings()]);
  return { budget, currency, buyMinorPerPoint };
}

/** The only place where points are made, or taken away for good. */
export async function rechargeBudgetAction(input: unknown): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = { action: "budget.recharge", actor: { id: session.user.id, email: session.user.email } };
  let details: Record<string, unknown> | undefined;
  try {
    const { amount, direction, reason, idempotencyKey } = budgetRechargeSchema.parse(input);
    details = { direction, amountMinor: amount, reason };
    const result = await rechargeBudget({ amountMinor: amount, direction, reason, adminId: session.user.id, idempotencyKey });
    // The same click again: the journal already has its line.
    if (!result.duplicate) {
      await writeAuditLog({ ...audit, status: "ok", details: { ...details, transactionId: result.transactionId, balanceMinor: result.balanceMinor } });
    }
    for (const path of ["/admin", "/admin/caisse", "/admin/audit"]) revalidatePath(path);
    return { ok: true, message: `Budget ${direction === "add" ? "rechargé" : "diminué"}. Il reste ${points(result.balanceMinor)}.` };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({ ...audit, status: "error", errorMessage: message, details });
    return { ok: false, message };
  }
}

/** « Budget bas » at this number or under; null takes the warning away. */
export async function setBudgetAlertAction(input: unknown): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = { action: "budget.alert", actor: { id: session.user.id, email: session.user.email } };
  try {
    const { alert } = budgetAlertSchema.parse(input);
    await getWalletSettings();
    await db
      .update(walletSettings)
      .set({ budgetAlertPoints: alert, updatedBy: session.user.id })
      .where(eq(walletSettings.id, WALLET_SETTINGS_ID));
    await writeAuditLog({ ...audit, status: "ok", details: { alert } });
    for (const path of ["/admin", "/admin/caisse", "/admin/settings", "/admin/audit"]) revalidatePath(path);
    return { ok: true, message: alert === null ? "Alerte enlevée." : `Alerte à ${points(alert)}, enregistrée.` };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({ ...audit, status: "error", errorMessage: message });
    return { ok: false, message };
  }
}
