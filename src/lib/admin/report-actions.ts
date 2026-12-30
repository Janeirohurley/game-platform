"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { closeAsDisabled, dismissReport, reportedPlayer } from "@/lib/reports/reports";
import { banUserAction, type AdminActionResult } from "./actions";
import { targetOf, writeAuditLog } from "./audit";
import { adminMessage } from "./messages";
import { requireAdminSession } from "./session";

const CLOSED: AdminActionResult = { ok: false, message: "Ce signalement est déjà fermé. Actualise la page." };

export async function dismissReportAction(reportId: string): Promise<AdminActionResult> {
  const { user: admin } = await requireAdminSession();
  const actor = { id: admin.id, email: admin.email };
  try {
    const id = z.string().max(64).parse(reportId);
    const reportedId = await reportedPlayer(id, admin.id);
    if (!reportedId || !(await dismissReport(id, admin.id))) return CLOSED;
    await writeAuditLog({ action: "report.dismiss", status: "ok", actor, target: await targetOf(reportedId) });
    revalidatePath("/admin", "layout");
    return { ok: true, message: "Le signalement est classé." };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({ action: "report.dismiss", status: "error", actor, errorMessage: message });
    return { ok: false, message };
  }
}

/** The usual ban, with its own rules and its own line in the journal, then the report is closed. */
export async function disableReportedAction(
  reportId: string,
  input: { reason: string; days?: number },
): Promise<AdminActionResult> {
  const { user: admin } = await requireAdminSession();
  const actor = { id: admin.id, email: admin.email };
  const action = "report.disable";
  try {
    const reportedId = await reportedPlayer(z.string().max(64).parse(reportId), admin.id);
    if (!reportedId) return CLOSED;
    const target = await targetOf(reportedId);
    const details = { reason: input.reason.trim() };

    const result = await banUserAction({ userId: reportedId, reason: input.reason, days: input.days });
    if (!result.ok) {
      await writeAuditLog({ action, status: "error", actor, target, details, errorMessage: result.message });
      return result;
    }
    await closeAsDisabled(reportedId, admin.id);
    await writeAuditLog({ action, status: "ok", actor, target, details });
    revalidatePath("/admin", "layout");
    return result;
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({ action, status: "error", actor, errorMessage: message });
    return { ok: false, message };
  }
}
