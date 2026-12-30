import { csvResponse } from "@/lib/admin/csv";
import { stamp } from "@/lib/admin/format";
import { requireAdminSession } from "@/lib/admin/session";
import { readParams } from "@/lib/admin/url-params";
import { CASH_KIND_LABELS, CASH_PERIODS, cashTitle, firstDay, listCash, readCashFacts } from "@/lib/wallet/cash-result";
import { minorToMajorString } from "@/lib/wallet/money";

export async function GET(request: Request) {
  await requireAdminSession();
  const { oneOf } = await readParams(
    Promise.resolve(Object.fromEntries(new URL(request.url).searchParams)),
  );
  const facts = await readCashFacts();
  const rows = facts ? await listCash(facts, firstDay(oneOf("periode", CASH_PERIODS), facts.openedAt)) : [];
  const amount = (minor: number, currency: string) => Number(minorToMajorString(minor, currency));
  return csvResponse(
    "mini-compta",
    ["Date", "Sorte", "Quoi", "Raison", "Points", "Entrée", "Sortie", "Monnaie", `En caisse après${facts ? ` (${facts.currency})` : ""}`, "Noté par"],
    rows.map((row) => [
      stamp(row.at),
      CASH_KIND_LABELS[row.kind],
      cashTitle(row),
      row.reason,
      row.points,
      row.amount >= 0 ? amount(row.amount, row.currency) : null,
      row.amount < 0 ? amount(-row.amount, row.currency) : null,
      row.currency,
      amount(row.after, facts!.currency),
      row.admin,
    ]),
  );
}
