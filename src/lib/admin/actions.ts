"use server";

/**
 * Admin server actions — the ONLY mutation path from the console.
 *
 * Every action:
 *   1. re-verifies the caller's platform `admin` role SERVER-SIDE
 *      (requireAdminSession — UI hiding is never the security),
 *   2. delegates to the Better Auth admin plugin (auth.api), which
 *      owns the business rules (self-ban, role hierarchy…),
 *   3. writes an AUDIT row (ok AND error outcomes) — Phase 11:
 *      « qui a fait quoi, sur qui, quand, avec quel paramètre »,
 *   4. returns a plain { ok, message } — real result, no fake success;
 *      failures are said in French (messages.ts).
 *
 * No operation is invented: ban/unban/setRole/revoke sessions are the
 * plugin's endpoints, backed by the user.role/banned/ban_reason/
 * ban_expires columns added in Phase 1.
 */

import { headers } from "next/headers";

import { requestDeletion, REFUSALS } from "@/lib/account/deletion";
import { keepOpenConnections } from "@/lib/account/connections";
import { getSeat } from "@/lib/admin/realtime-rooms";
import { formatDay } from "@/lib/admin/format";
import { auth } from "@/lib/auth";
import { requireAdminSession } from "@/lib/admin/session";
import { targetOf, writeAuditLog } from "@/lib/admin/audit";
import { adminMessage } from "@/lib/admin/messages";

export interface AdminActionResult {
  ok: boolean;
  message: string;
}

export async function banUserAction(input: {
  userId: string;
  /** Mandatory: it stays in the journal, and it is in the mail to the player. */
  reason: string;
  /** Duration in days; 0 / undefined = permanent. */
  days?: number;
}): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  if (session.user.id === input.userId) {
    return { ok: false, message: "Tu ne peux pas désactiver ton propre compte." };
  }

  const days = input.days ?? 0;
  if (!Number.isInteger(days) || days < 0 || days > 3650) {
    return { ok: false, message: "Choisis entre 1 et 3 650 jours." };
  }

  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (!reason) return { ok: false, message: "Écris pourquoi." };

  const target = await targetOf(input.userId);
  const auditBase = {
    actor: { id: session.user.id, email: session.user.email },
    target,
    details: {
      reason,
      days: days || null,
    },
  };

  // Excluded says more than disabled: lifting or changing it goes another way.
  if (target.excluded) return { ok: false, message: "Ce compte est déjà exclu." };

  try {
    // Better Auth deletes the sessions: what they prove stays.
    await keepOpenConnections(input.userId);
    await auth.api.banUser({
      body: {
        userId: input.userId,
        banReason: reason,
        banExpiresIn: days ? days * 24 * 60 * 60 : undefined,
      },
      headers: await headers(),
    });
    await writeAuditLog({ action: "ban", status: "ok", ...auditBase });
    return {
      ok: true,
      message: `${target.name} : compte désactivé ${days ? `pour ${days} jour${days > 1 ? "s" : ""}` : "pour toujours"}.`,
    };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({
      action: "ban",
      status: "error",
      ...auditBase,
      errorMessage: message,
    });
    return { ok: false, message };
  }
}

export async function unbanUserAction(input: {
  userId: string;
}): Promise<AdminActionResult> {
  const session = await requireAdminSession();

  const target = await targetOf(input.userId);
  const auditBase = {
    actor: { id: session.user.id, email: session.user.email },
    target,
  };

  if (target.excluded) return { ok: false, message: "Ce compte est exclu. Lève d’abord l’exclusion." };

  try {
    await auth.api.unbanUser({
      body: { userId: input.userId },
      headers: await headers(),
    });
    await writeAuditLog({ action: "unban", status: "ok", ...auditBase });
    return { ok: true, message: `${target.name} peut se reconnecter.` };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({
      action: "unban",
      status: "error",
      ...auditBase,
      errorMessage: message,
    });
    return { ok: false, message };
  }
}

export async function setUserRoleAction(input: {
  userId: string;
  role: "admin" | "user";
}): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  if (session.user.id === input.userId) {
    return { ok: false, message: "Tu ne peux pas changer ton propre rôle." };
  }

  const target = await targetOf(input.userId);
  if (target.isBot) {
    return { ok: false, message: "Un robot ne peut pas être admin." };
  }
  if (target.excluded) return { ok: false, message: "Ce compte est exclu. Lève d’abord l’exclusion." };
  const auditBase = {
    actor: { id: session.user.id, email: session.user.email },
    target,
    details: { role: input.role },
  };

  try {
    await auth.api.setRole({
      body: { userId: input.userId, role: input.role },
      headers: await headers(),
    });
    await writeAuditLog({ action: "set_role", status: "ok", ...auditBase });
    return {
      ok: true,
      message:
        input.role === "admin"
          ? `${target.name} a maintenant le rôle admin.`
          : `${target.name} n’a plus le rôle admin.`,
    };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({
      action: "set_role",
      status: "error",
      ...auditBase,
      errorMessage: message,
    });
    return { ok: false, message };
  }
}

export async function revokeUserSessionsAction(input: {
  userId: string;
}): Promise<AdminActionResult> {
  const session = await requireAdminSession();

  const target = await targetOf(input.userId);
  const auditBase = {
    actor: { id: session.user.id, email: session.user.email },
    target,
  };

  try {
    await keepOpenConnections(input.userId);
    await auth.api.revokeUserSessions({
      body: { userId: input.userId },
      headers: await headers(),
    });
    await writeAuditLog({
      action: "revoke_sessions",
      status: "ok",
      ...auditBase,
    });
    return { ok: true, message: `${target.name} : déconnexion faite partout.` };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({
      action: "revoke_sessions",
      status: "error",
      ...auditBase,
      errorMessage: message,
    });
    return { ok: false, message };
  }
}


/** At the player's request: the same waiting, the same refusals, the same way back. */
export async function deleteAccountAction(input: { userId: string }): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  if (session.user.id === input.userId) {
    return { ok: false, message: "Supprime ton propre compte depuis ton profil." };
  }

  const target = await targetOf(input.userId);
  const auditBase = {
    action: "account.delete",
    actor: { id: session.user.id, email: session.user.email },
    target,
  };

  try {
    const result = (await getSeat(input.userId)) ? { refused: "seated" as const } : await requestDeletion(input.userId);
    if ("refused" in result) {
      const message = REFUSALS[result.refused][1];
      await writeAuditLog({ status: "error", ...auditBase, errorMessage: message });
      return { ok: false, message };
    }
    await writeAuditLog({ status: "ok", ...auditBase });
    return { ok: true, message: `${target.name} : compte supprimé le ${formatDay(result.until)}, sauf retour.` };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({ status: "error", ...auditBase, errorMessage: message });
    return { ok: false, message };
  }
}
