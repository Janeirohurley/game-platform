"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { decideReferral } from "@/lib/referral/referrals";
import { isComplete, saveReferralSettings } from "@/lib/referral/settings";
import { referralSettingsSchema } from "@/lib/validation/referral";
import { WalletError } from "@/lib/wallet/errors";
import { writeAuditLog } from "./audit";
import { adminMessage } from "./messages";
import type { AdminActionResult } from "./points-actions";
import { requireAdminSession } from "./session";

export async function updateReferralSettingsAction(input: unknown): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = {
    action: "referral.settings.update",
    actor: { id: session.user.id, email: session.user.email },
  };
  try {
    const values = referralSettingsSchema.parse(input);
    if (values.open && !isComplete(values)) {
      return { ok: false, message: "Remplis tous les réglages avant d’allumer les cadeaux." };
    }
    await saveReferralSettings(values, session.user.id);
    await writeAuditLog({ ...audit, status: "ok", details: { ...values } });
    revalidatePath("/admin/settings");
    revalidatePath("/admin/audit");
    revalidatePath("/wallet");
    return {
      ok: true,
      message: values.open ? "Enregistré. Le parrainage est ouvert." : "Enregistré. Rien n’est payé pour le moment.",
    };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({ ...audit, status: "error", errorMessage: message });
    return { ok: false, message };
  }
}

/** A friend finished while the referral was closed: the gifts of today, or nothing. */
export async function decideReferralAction(id: unknown, give: unknown): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = {
    action: give === true ? "referral.pay" : "referral.refuse",
    actor: { id: session.user.id, email: session.user.email },
  };
  try {
    const { friendId, friend, inviter } = await decideReferral(z.string().max(64).parse(id), z.boolean().parse(give), session.user.id);
    await writeAuditLog({ ...audit, status: "ok", target: { userId: friendId, gamerTag: friend }, details: { inviter } });
    revalidatePath("/admin/settings");
    revalidatePath("/admin/audit");
    return { ok: true, message: give ? "Les cadeaux sont payés." : "C’est noté : rien n’est payé." };
  } catch (error) {
    const message =
      error instanceof WalletError && error.code === "forbidden" && !error.details?.own
        ? "Un des deux comptes est désactivé ou bloqué. Rien n’est payé."
        : adminMessage(error);
    await writeAuditLog({ ...audit, status: "error", errorMessage: message });
    return { ok: false, message };
  }
}
