import { dayKey, formatDate, formatDay } from "@/lib/admin/format";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { CASH_KIND_LABELS, CASH_PERIODS, cashCauses, cashResult, cashTitle, dailyResults, firstDay, listCash, readCashFacts } from "@/lib/wallet/cash-result";
import { getWalletSettings } from "@/lib/wallet/settings";
import { OpeningQuestion } from "./cash-window";
import { ComptaView } from "./compta-view";
import { SiteTabs } from "./site-tabs";
import { PageHeader, Pager, points } from "./ui";

const PAGE_SIZE = 20;
const PATH = "/admin/caisse";

/** The money of the site. The caller checked that this is an administrator. */
export async function ComptaTab({ searchParams }: { searchParams: RawParams }) {
  const params = await readParams(searchParams);
  const periode = params.oneOf("periode", CASH_PERIODS);
  const facts = await readCashFacts();
  if (!facts) {
    const { currency } = await getWalletSettings();
    return (
      <>
        <PageHeader title="Compte du site" subtitle="L’argent qui entre, l’argent qui sort, et ce que le site gagne ou perd." />
        <SiteTabs open="compta" />
        <OpeningQuestion currency={currency} />
      </>
    );
  }

  const now = new Date();
  const today = dayKey(now);
  const from = firstDay(periode, facts.openedAt, now);
  const noon = (day: string) => new Date(`${day}T12:00:00Z`);
  const month = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(noon(today));
  const total = facts.cash.reduce((sum, { day, lines }) => sum + (day >= from ? lines : 0), 0);
  const page = Math.min(params.page, Math.max(1, Math.ceil(total / PAGE_SIZE)));
  const rows = await listCash(facts, from, { page, pageSize: PAGE_SIZE });
  const href = (periode: string | undefined, page?: number) => hrefWith(PATH, { onglet: "compta", periode, page });
  const other = (currency: string | null) => currency !== null && currency !== facts.currency;

  return (
    <ComptaView
      data={{
        ...cashResult(facts, from, today),
        causes: cashCauses(facts, from, today),
        currency: facts.currency,
        otherCurrency: facts.cash.some(({ currency }) => other(currency)) || facts.requests.some(({ payoutCurrency }) => other(payoutCurrency)),
        period: {
          label: periode === "week" ? "sur 7 jours" : periode === "all" ? "depuis le début" : month,
          since: from === dayKey(facts.openedAt) ? formatDay(facts.openedAt, now) : null,
          chips: [
            { label: month[0].toUpperCase() + month.slice(1), href: href(undefined), open: !periode },
            { label: "7 jours", href: href("week"), open: periode === "week" },
            { label: "Depuis le début", href: href("all"), open: periode === "all" },
          ],
        },
        exportHref: hrefWith(`${PATH}/export`, { periode }),
        days: dailyResults(facts, from, today).map(({ day, result }) => ({ label: formatDay(noon(day), now), result })),
        lines: rows.map((row) => ({
          id: row.id,
          title: cashTitle(row),
          text: `${formatDate(row.at, now)}, ${row.points === null ? CASH_KIND_LABELS[row.kind] : points(row.points)}`,
          amount: row.amount,
          currency: row.currency,
          after: row.after,
        })),
      }}
    >
      <Pager page={page} pageSize={PAGE_SIZE} total={total} href={(to) => href(periode, to)} />
    </ComptaView>
  );
}
