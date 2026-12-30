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
  reason?: string;
  /** Duration in days; 0 / undefined = permanent. */
  days?: number;
}): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  if (session.user.id === input.userId) {
    return { ok: false, message: "Tu ne peux pas bannir ton propre compte." };
  }

  const days = input.days ?? 0;
  if (!Number.isInteger(days) || days < 0 || days > 3650) {
    return { ok: false, message: "Choisis entre 1 et 3 650 jours." };
  }

  const target = await targetOf(input.userId);
  const auditBase = {
    actor: { id: session.user.id, email: session.user.email },
    target,
    details: {
      reason: input.reason?.trim() || null,
      days: days || null,
    },
  };

  try {
    await auth.api.banUser({
      body: {
        userId: input.userId,
        banReason: input.reason?.trim() || undefined,
        banExpiresIn: days ? days * 24 * 60 * 60 : undefined,
      },
      headers: await headers(),
    });
    await writeAuditLog({ action: "ban", status: "ok", ...auditBase });
    return {
      ok: true,
      message: `${target.name} : banni ${days ? `pour ${days} jour${days > 1 ? "s" : ""}` : "pour toujours"}.`,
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
