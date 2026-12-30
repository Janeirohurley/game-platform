"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { wide } from "@/components/wallet/wallet-shared";
import { db } from "@/lib/db";
import { recordCash } from "@/lib/wallet/cash";
import { isCashOpen, openCash } from "@/lib/wallet/cash-result";
import { formatMoney } from "@/lib/wallet/money";
import { getWalletSettings } from "@/lib/wallet/settings";
import { writeAuditLog } from "./audit";
import { adminMessage } from "./messages";
import { requireAdminSession } from "./session";

interface CashActionResult {
  ok: boolean;
  message: string;
}

/** Far under the safe integers: a line cannot be erased, so its sums must always stay readable. */
const MAX_LINE = 1_000_000_000_000;
const currency = z.string().length(3);
const openingSchema = z.object({ amountMinor: z.number().int().min(0).max(MAX_LINE), currency });
const lineSchema = z.object({
  kind: z.enum(["expense", "income"]),
  amountMinor: z.number().int().positive().max(MAX_LINE),
  currency,
  reason: z.string().trim().min(3).max(120),
  idempotencyKey: z.uuid(),
});

class Refused extends Error {}

/** `write` gives what goes in the journal, or null when the line was already there. */
async function noted(
  fallback: Record<string, unknown>,
  write: (adminId: string) => Promise<{ kind: string; amountMinor: number; currency: string; reason?: string } | null>,
): Promise<CashActionResult> {
  const { user } = await requireAdminSession();
  const line = { action: "cash.line", actor: { id: user.id, email: user.email } };
  try {
    const details = await write(user.id);
    revalidatePath("/admin/caisse");
    if (!details) return { ok: true, message: "C’était déjà noté : rien n’a été ajouté." };
    await writeAuditLog({ ...line, status: "ok", details });
    revalidatePath("/admin/audit");
    return { ok: true, message: `C’est noté : ${wide(formatMoney(Math.abs(details.amountMinor), details.currency))}.` };
  } catch (error) {
    const message = error instanceof Refused ? error.message : adminMessage(error);
    await writeAuditLog({ ...line, status: "error", errorMessage: message, details: fallback });
    return { ok: false, message };
  }
}

/** The amount was typed in this currency: another one now would change its meaning. */
async function sameCurrency(typed: string) {
  if ((await getWalletSettings()).currency !== typed) throw new Refused("La monnaie du site a changé. Actualise la page.");
}

/** The money already there on the first day. */
export async function openCashAction(input: unknown): Promise<CashActionResult> {
  return noted({ kind: "opening" }, async (adminId) => {
    const parsed = openingSchema.parse(input);
    await sameCurrency(parsed.currency);
    return (await openCash({ ...parsed, adminId })) ? { kind: "opening", ...parsed } : null;
  });
}

/** An expense, or money which is not a sale. */
export async function addCashLineAction(input: unknown): Promise<CashActionResult> {
  return noted({}, async (adminId) => {
    const { idempotencyKey, ...line } = lineSchema.parse(input);
    await sameCurrency(line.currency);
    if (!(await isCashOpen())) throw new Refused("Écris d’abord l’argent que tu as déjà en caisse.");
    const amountMinor = line.kind === "expense" ? -line.amountMinor : line.amountMinor;
    const written = await recordCash(db, { ...line, amountMinor, adminId, idempotencyKey: `cash:${adminId}:${idempotencyKey}` });
    return written ? { ...line, amountMinor } : null;
  });
}
