import { csvResponse } from "@/lib/admin/csv";
import { CATS, readPeriod, type PeriodKey } from "@/lib/admin/dossier";
import { getAccount, listMovements } from "@/lib/admin/dossier-queries";
import { dayKey, formatTime } from "@/lib/admin/format";
import { requireAdminSession } from "@/lib/admin/session";

/** « 28/12/2026 », as the French spreadsheets read a date. */
const day = (date: Date) => dayKey(date).split("-").reverse().join("/");

/** Every movement of the filters of « Points », the first one first. */
export async function GET(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  await requireAdminSession();
  const account = await getAccount((await params).userId);
  if (!account) return new Response("Compte introuvable", { status: 404 });
  const query = new URL(request.url).searchParams;
  const text = (name: string) => (query.get(name) ?? "").trim().slice(0, 120);
  const cats = CATS.filter(([cat]) => cat === text("type")).map(([cat]) => cat);
  const { rows } = await listMovements(account.user.id, account.wallet?.id, {
    period: readPeriod(text("per") as PeriodKey, text("du"), text("au")),
    cats: cats.length ? cats : undefined,
    search: text("q"),
    limit: 1_000_000,
  });
  return csvResponse(
    `mouvements-${account.user.deletedAt ? account.user.id.slice(0, 8) : account.name.replace(/[^\w-]+/g, "_")}`,
    ["Date", "Heure", "Mouvement", "Détail", "Avec", "Entré", "Sorti", "Solde après", "Par", "Référence"],
    rows
      .filter(({ failed }) => !failed)
      .reverse()
      .map(({ at, title, why, who, other, delta, after, by, tx }) => [
        day(at),
        formatTime(at),
        title,
        why,
        who.length ? who.join(", ") : other,
        delta > 0 ? delta : "",
        delta < 0 ? -delta : "",
        after,
        by ?? "Le site",
        tx,
      ]),
  );
}
