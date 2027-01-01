"use server";

/**
 * Admin points server actions — the ONLY path that moves a user's points.
 *
 * Every action follows the house rules (lib/admin/actions.ts):
 *   1. re-verifies the caller's `admin` role SERVER-SIDE,
 *   2. validates input against the shared Zod schemas,
 *   3. calls the wallet service (never writes money directly),
 *   4. writes an AUDIT row for ok AND error outcomes,
 *   5. returns { ok, message } — a real result, no fake success.
 */

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { losesPoints } from "@/lib/agents/rules";
import { getAgentSettings } from "@/lib/agents/settings";
import { db } from "@/lib/db";
import { withdrawalRequests } from "@/lib/db/schema/points";
import { adjustUserPoints } from "@/lib/wallet/admin-adjustments";
import {
  approveWithdrawalRequest,
  markWithdrawalRequestPaid,
  rejectWithdrawalRequest,
} from "@/lib/wallet/withdrawal-requests";
import {
  adminAdjustPointsSchema,
  walletSettingsUpdateSchema,
} from "@/lib/validation/wallet";
import { getWalletSettings, updateWalletSettings } from "@/lib/wallet/settings";
import { count, points } from "@/components/wallet/wallet-shared";
import { targetOf, writeAuditLog } from "./audit";
import { adminMessage } from "./messages";
import { requireAdminSession } from "./session";

export interface AdminActionResult {
  ok: boolean;
  message: string;
}

/** Sell or give points, or put something right. */
export async function adjustPointsAction(
  input: unknown,
): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = {
    actor: { id: session.user.id, email: session.user.email },
  };

  let target: Awaited<ReturnType<typeof targetOf>> | undefined;
  try {
    const parsed = adminAdjustPointsSchema.parse(input);
    target = await targetOf(parsed.targetUserId);
    if (target.isBot && parsed.direction === "credit") return { ok: false, message: "Un robot ne reçoit pas de points." };
    const sale = parsed.kind === "sale" ? parsed : null;
    if (sale && sale.currency !== (await getWalletSettings()).currency) {
      return { ok: false, message: "La monnaie a changé dans Tarifs. Ferme cette fenêtre et recommence." };
    }
    const result = await adjustUserPoints({
      targetUserId: parsed.targetUserId,
      amountMinor: parsed.amount,
      direction: parsed.direction,
      kind: parsed.kind,
      moneyMinor: sale?.moneyMinor,
      reason: parsed.reason,
      adminId: session.user.id,
      idempotencyKey: parsed.idempotencyKey,
    });

    // The same click again: the journal already has its line.
    if (!result.duplicate) await writeAuditLog({
      action:
        parsed.direction === "credit"
          ? "wallet.points.credit"
          : "wallet.points.debit",
      status: "ok",
      ...audit,
      target,
      details: {
        amountMinor: parsed.amount,
        kind: parsed.kind,
        moneyMinor: sale?.moneyMinor,
        currency: sale?.currency,
        reason: parsed.reason,
        transactionId: result.transactionId,
        balanceMinor: result.balanceMinor,
      },
    });

    revalidatePath("/admin/wallets");
    revalidatePath("/admin/caisse");
    revalidatePath("/admin/audit");
    revalidatePath("/wallet");
    return {
      ok: true,
      message: `${points(parsed.amount)} ${sale ? "vendus" : parsed.direction === "credit" ? "ajoutés" : "retirés"}. Nouveau solde de ${target.name} : ${count(result.balanceMinor)}.`,
    };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({
      action: "wallet.points.adjust",
      status: "error",
      ...audit,
      target,
      errorMessage: message,
      details: { input: typeof input === "object" ? input : undefined },
    });
    return { ok: false, message };
  }
}

async function requestTarget(requestId: string) {
  const rows = await db
    .select({ userId: withdrawalRequests.userId })
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.id, requestId))
    .limit(1);
  return rows[0] ? targetOf(rows[0].userId) : undefined;
}

export async function approveWithdrawalAction(
  requestId: string,
): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = {
    actor: { id: session.user.id, email: session.user.email },
  };
  try {
    const target = await requestTarget(requestId);
    const request = await approveWithdrawalRequest({ requestId, adminId: session.user.id });
    await writeAuditLog({
      action: "wallet.withdrawal.approve",
      status: "ok",
      ...audit,
      target,
      details: { requestId, points: request.amountMinor },
    });
    revalidatePath("/admin/withdrawals");
    revalidatePath("/admin/audit");
    return { ok: true, message: "Demande acceptée. Il reste à la payer." };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({
      action: "wallet.withdrawal.approve",
      status: "error",
      ...audit,
      errorMessage: message,
      details: { requestId },
    });
    return { ok: false, message };
  }
}

export async function rejectWithdrawalAction(input: {
  requestId: string;
  reason: string;
}): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = {
    actor: { id: session.user.id, email: session.user.email },
  };
  try {
    const target = await requestTarget(input.requestId);
    const { request } = await rejectWithdrawalRequest({
      requestId: input.requestId,
      adminId: session.user.id,
      reason: input.reason,
    });
    await writeAuditLog({
      action: "wallet.withdrawal.reject",
      status: "ok",
      ...audit,
      target,
      details: { requestId: input.requestId, points: request.amountMinor, reason: input.reason.trim() },
    });
    revalidatePath("/admin/withdrawals");
    revalidatePath("/admin/audit");
    revalidatePath("/wallet");
    return { ok: true, message: "Demande refusée, points rendus." };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({
      action: "wallet.withdrawal.reject",
      status: "error",
      ...audit,
      errorMessage: message,
      details: { requestId: input.requestId },
    });
    return { ok: false, message };
  }
}

export async function markWithdrawalPaidAction(
  requestId: string,
  /** They read that the points are frozen. */
  seenFrozen = false,
): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = {
    actor: { id: session.user.id, email: session.user.email },
  };
  try {
    const target = await requestTarget(requestId);
    const request = await markWithdrawalRequestPaid({ requestId, adminId: session.user.id, seenFrozen: seenFrozen === true });
    await writeAuditLog({
      action: "wallet.withdrawal.paid",
      status: "ok",
      ...audit,
      target,
      details: { requestId, points: request.amountMinor },
    });
    revalidatePath("/admin/withdrawals");
    revalidatePath("/admin/audit");
    return { ok: true, message: "C’est noté : payé." };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({
      action: "wallet.withdrawal.paid",
      status: "error",
      ...audit,
      errorMessage: message,
      details: { requestId },
    });
    return { ok: false, message };
  }
}

export async function updateWalletSettingsAction(
  input: unknown,
): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = {
    actor: { id: session.user.id, email: session.user.email },
  };
  try {
    const parsed = walletSettingsUpdateSchema.parse(input);
    const agentRules = await getAgentSettings();
    if (agentRules.open && losesPoints(agentRules, parsed)) {
      return { ok: false, message: "Avec ces prix, les commissions des agents donnent plus que ce que le site garde. Baisse-les d’abord dans les réglages des agents." };
    }
    const updated = await updateWalletSettings({
      ...parsed,
      updatedBy: session.user.id,
    });
    await writeAuditLog({
      action: "wallet.settings.update",
      status: "ok",
      ...audit,
      details: {
        currency: updated.currency,
        buyMinorPerPoint: updated.buyMinorPerPoint,
        sellMinorPerPoint: updated.sellMinorPerPoint,
        minWithdrawalPoints: updated.minWithdrawalPoints,
      },
    });
    revalidatePath("/admin/settings");
    revalidatePath("/wallet");
    revalidatePath("/admin/audit");
    return { ok: true, message: "Tarifs enregistrés." };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({
      action: "wallet.settings.update",
      status: "error",
      ...audit,
      errorMessage: message,
    });
    return { ok: false, message };
  }
}
