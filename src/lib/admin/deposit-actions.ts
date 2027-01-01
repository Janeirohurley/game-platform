"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { points } from "@/components/wallet/wallet-shared";
import { receiveDeposit, refuseDeposit, type DepositRow } from "@/lib/wallet/deposit-requests";
import { targetOf, writeAuditLog } from "./audit";
import { adminMessage } from "./messages";
import type { AdminActionResult } from "./points-actions";
import { requireAdminSession } from "./session";

const idSchema = z.string().min(1).max(64);
const reasonSchema = z.string().trim().min(3).max(240);

/** Same steps as the withdrawals: role, input, service, journal, answer. */
async function answer(
  action: "wallet.deposit.receive" | "wallet.deposit.refuse",
  decide: (adminId: string) => Promise<{ deposit: DepositRow; duplicate: boolean }>,
  message: (deposit: DepositRow, name: string) => string,
  reason?: string,
): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const actor = { id: session.user.id, email: session.user.email };
  try {
    const { deposit, duplicate } = await decide(session.user.id);
    const target = await targetOf(deposit.userId);
    if (!duplicate) {
      await writeAuditLog({
        action,
        status: "ok",
        actor,
        target,
        details: {
          requestId: deposit.id,
          points: deposit.amountMinor,
          moneyMinor: deposit.moneyMinor,
          currency: deposit.moneyCurrency,
          reference: deposit.reference,
          reason,
        },
      });
    }
    for (const path of ["/admin/deposits", "/admin/caisse", "/admin/audit", "/wallet"]) revalidatePath(path);
    return { ok: true, message: message(deposit, target.name) };
  } catch (error) {
    const errorMessage = adminMessage(error);
    await writeAuditLog({ action, status: "error", actor, errorMessage });
    return { ok: false, message: errorMessage };
  }
}

export async function receiveDepositAction(id: string): Promise<AdminActionResult> {
  return answer(
    "wallet.deposit.receive",
    async (adminId) => receiveDeposit(idSchema.parse(id), adminId),
    (deposit, name) => `${points(deposit.amountMinor)} pour ${name}.`,
  );
}

export async function refuseDepositAction(id: string, reason: string): Promise<AdminActionResult> {
  return answer(
    "wallet.deposit.refuse",
    async (adminId) => refuseDeposit(idSchema.parse(id), adminId, reasonSchema.parse(reason)),
    () => "Dépôt refusé. Le joueur peut lire la raison.",
    typeof reason === "string" ? reason.trim().slice(0, 240) : undefined,
  );
}
