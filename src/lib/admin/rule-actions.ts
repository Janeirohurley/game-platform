"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { GAMES, variantOf, variantRule } from "@/lib/games/registry";
import { TALK } from "@/lib/realtime/talk";
import { readClosedRules, setRule } from "@/lib/site-rules";
import { writeAuditLog } from "./audit";
import { ruleText } from "./journal";
import { adminMessage } from "./messages";
import type { AdminActionResult } from "./points-actions";
import { askPaidCheck, setTableOff } from "./realtime-rooms";
import { requireAdminSession } from "./session";

/** Opens or closes one thing, at once and for everyone (see lib/site-rules.ts). */
export async function setRuleAction(rule: unknown, open: unknown): Promise<AdminActionResult & { note?: string }> {
  const session = await requireAdminSession();
  const audit = { action: "site.rule", actor: { id: session.user.id, email: session.user.email } };
  const details = { rule: String(rule).slice(0, 60), open: open === true };
  try {
    const closed = await readClosedRules();
    if (!details.open && GAMES.every(({ id }) => `game:${id}` === rule || closed.includes(`game:${id}`))) {
      return { ok: false, message: "C’est le dernier jeu visible. Ouvres-en un autre d’abord." };
    }
    const [kind, game] = details.rule.split(":");
    const variants = kind === "variant" && !details.open ? (variantOf(game)?.values ?? []) : [];
    if (variants.length > 0 && variants.every(({ value }) => variantRule(game, value) === rule || closed.includes(variantRule(game, value)))) {
      return { ok: false, message: "C’est le dernier type ouvert. Pour tout fermer, cache le jeu avec « Visible »." };
    }
    const changed = await setRule(z.string().parse(rule), z.boolean().parse(open));
    if (changed) await writeAuditLog({ ...audit, status: "ok", details });
    // The game server gets the list with its check.
    const told = /^(deposit|withdrawal|mail):/.test(details.rule) || (await askPaidCheck());
    revalidatePath("/", "layout");
    const what = ruleText(details.rule);
    const note = told ? undefined : "Le serveur de jeu ne répond pas : les tables suivront dès son retour.";
    return {
      ok: true,
      message: `${what.charAt(0).toUpperCase()}${what.slice(1)} : ${details.rule.startsWith("mail:") ? (details.open ? "allumé" : "éteint") : details.open ? "ouvert" : "fermé"}.${note ? ` ${note}` : ""}`,
      note,
    };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({ ...audit, status: "error", errorMessage: message, details });
    return { ok: false, message };
  }
}

/** What an administrator closes at one table under way, and nowhere else. */
export async function setTableTalkAction(input: unknown): Promise<AdminActionResult> {
  const session = await requireAdminSession();
  const audit = { action: "table.talk", actor: { id: session.user.id, email: session.user.email } };
  try {
    const table = z.object({ roomId: z.string().min(1).max(64), gameId: z.string().max(40), off: z.array(z.enum(TALK)).max(3) }).parse(input);
    if (!(await setTableOff(table.roomId, table.off))) {
      return { ok: false, message: "Cette table ne répond plus. Actualise la page." };
    }
    await writeAuditLog({ ...audit, status: "ok", details: table });
    for (const path of ["/admin/rooms", "/admin/audit"]) revalidatePath(path);
    return { ok: true, message: "C’est changé à cette table." };
  } catch (error) {
    const message = adminMessage(error);
    await writeAuditLog({ ...audit, status: "error", errorMessage: message });
    return { ok: false, message };
  }
}
