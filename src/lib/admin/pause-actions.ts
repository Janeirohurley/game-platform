"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { setPause } from "@/lib/site-pause";
import { writeAuditLog } from "./audit";
import { formatDate } from "./format";
import { adminMessage } from "./messages";
import type { AdminActionResult } from "./points-actions";
import { requireAdminSession } from "./session";

/** Closes the site to everyone but the administrators. Null: opens it again. */
export async function setPauseAction(until: unknown): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = {
    action: "site.pause",
    actor: { id: session.user.id, email: session.user.email },
    details: { until: until === null ? null : String(until).slice(0, 40) },
  };
  try {
    const date = until === null ? null : new Date(z.iso.datetime().parse(until));
    if (date && date.getTime() <= Date.now()) {
      return { ok: false, message: "Cette date est déjà passée. Choisis-en une autre." };
    }
    await setPause(date);
    await writeAuditLog({ ...audit, status: "ok" });
    revalidatePath("/", "layout");
    return { ok: true, message: date ? `Le site est en pause jusqu’au ${formatDate(date)}.` : "Le site est rouvert." };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({ ...audit, status: "error", errorMessage: message });
    return { ok: false, message };
  }
}
