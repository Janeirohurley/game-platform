import Link from "next/link";

import { AdminIcon, type AdminIconName } from "@/components/admin/icons";
import { RechargeButton } from "@/components/admin/recharge-window";
import {
  BUTTON_MAUVE,
  Chips,
  count,
  Counter,
  Dot,
  FOCUS,
  GameIcon,
  gameLabel,
  List,
  NameLines,
  NoResult,
  ofName,
  PageHeader,
  Pager,
  points,
  SMALL,
  TITLE,
} from "@/components/admin/ui";
import { SiteTabs, Sums } from "@/components/admin/site-tabs";
import { signedPoints } from "@/components/wallet/wallet-shared";
import { formatDate } from "@/lib/admin/format";
import { getPointsSources, isBudgetLow, listSiteEntries, SITE_KINDS, type SiteKind } from "@/lib/admin/site-account";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { rakeText } from "@/lib/games/paid";
import { getWalletSettings } from "@/lib/wallet/settings";
import { cn } from "cn";

const PAGE_SIZE = 20;
const PATH = "/admin/caisse";

const KINDS: Record<SiteKind, { filter: string; icon: AdminIconName; color: string }> = {
  rake: { filter: "Parties", icon: "games", color: "#5b3fd0" },
  sale: { filter: "Ventes", icon: "points", color: "#5b3fd0" },
  gift: { filter: "Cadeaux", icon: "users", color: "#d63384" },
  withdrawal: { filter: "Retraits", icon: "withdrawals", color: "#1f7fe0" },
  agent: { filter: "Agents", icon: "agents", color: "#0f766e" },
  recharge: { filter: "Recharges", icon: "add", color: "#c98a05" },
  correction: { filter: "Corrections", icon: "rates", color: "#6b6380" },
  deleted: { filter: "Comptes supprimés", icon: "player", color: "#6b6380" },
};
/** Their line and their filter show only once there is something in them. */
const RARE: SiteKind[] = ["agent", "correction", "deleted"];

type Row = Awaited<ReturnType<typeof listSiteEntries>>[number];

/** « Ludo », « Vente à Aline », « Recharge » */
function titleOf({ kind, gameId, name, referral, amount }: Row): string {
  const who = name ?? "un joueur";
  switch (kind) {
    case "rake":
      return gameId ? gameLabel(gameId) : "Partie";
    case "sale":
      return `Vente à ${who}`;
    case "gift":
      return `${referral ? "Cadeau de parrainage" : "Cadeau"} à ${who}`;
    case "withdrawal":
      return `Retrait payé à ${who}`;
    case "agent":
      return amount > 0 ? `Agent, ${who}` : `Commissions de ${who}`;
    case "recharge":
      return amount > 0 ? "Recharge" : "Recharge enlevée";
    case "deleted":
      return `Compte supprimé ${ofName(who)}`;
    default:
      return `Correction, ${who}`;
  }
}

/** The budget of points of the site: what moved it, and where all the points are. */
export async function BudgetTab({ searchParams }: { searchParams: RawParams }) {
  const { page, oneOf } = await readParams(searchParams);
  const kind = oneOf("sorte", SITE_KINDS);
  const [sources, rows, { budgetAlertPoints: low }] = await Promise.all([
    getPointsSources(),
    listSiteEntries({ page, pageSize: PAGE_SIZE, kind }),
    getWalletSettings(),
  ]);
  const { site, kinds } = sources;
  const all = SITE_KINDS.reduce((sum, name) => sum + kinds[name].count, 0);
  const total = kind ? kinds[kind].count : all;

  const right = sources.gap === 0;
  const about = (row: Row) => `${row.matchId ? `N° ${count(row.number)}, ` : ""}${formatDate(row.at)}`;
  const detail = (row: Row) => (row.matchId ? `/admin/matches/payantes/${row.matchId}` : `/admin/transactions/${row.transactionId}`);
  const amount = (row: Row) => (
    <strong className={cn("whitespace-nowrap tabular-nums", row.amount > 0 && "text-[#0a7540]")}>{signedPoints(row.amount)}</strong>
  );
  const what = (row: Row, more = "") => (
    <span className="flex min-w-0 items-center gap-2.5">
      {row.gameId ? <GameIcon game={row.gameId} /> : <Dot {...KINDS[row.kind]} className="size-[38px] lg:size-10" />}
      <NameLines name={titleOf(row)}>
        {about(row)}
        {more}
      </NameLines>
    </span>
  );
  const moved = (label: string, name: SiteKind): [string, string] => [label, signedPoints(kinds[name].total)];

  return (
    <>
      <PageHeader title="Compte du site" subtitle="Le budget de points du site : ce qu’il reçoit, ce qu’il donne, et où sont tous les points.">
        <RechargeButton balance={site} />
      </PageHeader>
      <SiteTabs open="points" />

      {isBudgetLow({ site, low }) && (
        <p role="status" className="mb-3 flex items-start gap-2.5 rounded-[14px] bg-[#fff0bf] px-4 py-3 text-[15px] leading-5 font-semibold text-[#6e4a00] lg:mb-4">
          <AdminIcon name="warning" />
          {site <= 0
            ? "Le budget est vide. Les ventes et les cadeaux attendent une recharge. Les parties et les retraits continuent."
            : `Budget bas : il reste ${points(site)}. Recharge-le avant ta prochaine vente.`}
        </p>
      )}

      <div className="mb-3 grid grid-cols-2 gap-2 lg:mb-4 lg:grid-cols-3 lg:gap-4">
        <Counter label="Points du site" value={count(site)} className="max-lg:col-span-2">
          <Link href="/admin/settings#budget-alert" className="rounded hover:underline">
            {low === null ? "Aucune alerte choisie" : `Alerte à ${count(low)}`}
          </Link>
        </Counter>
        <Counter label="Reçus aujourd’hui" value={count(sources.inToday)} />
        <Counter label="Sortis aujourd’hui" value={count(sources.outToday)} />
      </div>

      <div className="mb-5 grid gap-2 lg:mb-6 lg:grid-cols-2 lg:gap-4 xl:grid-cols-3">
        <Sums
          title="D’où viennent les points"
          lines={[
            ["Recharges du budget", signedPoints(sources.recharged)],
            ["Ajoutés par l’administration, avant", signedPoints(sources.added)],
            ["Cadeaux du parrainage, avant", signedPoints(sources.gifts)],
            ["Retirés des soldes, avant", signedPoints(-sources.out)],
          ]}
          total={["Points sur le site", count(sources.from)]}
        />
        <Sums
          title="Où ils sont maintenant"
          lines={[
            ["Soldes des joueurs", count(sources.players)],
            ["Cagnottes des tables", count(sources.pots)],
            ["Retraits à payer", count(sources.waiting)],
            ["Compte du site", count(site)],
          ]}
          total={["Total", count(sources.now)]}
        />
        <p
          className={cn(
            "inline-flex items-center gap-1.5 px-1 text-[15px] font-bold lg:col-span-full xl:order-last",
            right ? "text-[#0a7540]" : "text-[#a92318]",
          )}
        >
          <AdminIcon name={right ? "done" : "warning"} className="size-4" />
          {right ? "Les deux totaux sont égaux : aucun point perdu." : `Les deux totaux ne sont pas égaux : ${count(Math.abs(sources.gap))} d’écart.`}
        </p>
        <Sums
          title="Ce qui a changé ce compte"
          lines={[
            moved("Recharges", "recharge"),
            moved("Part du site sur les parties", "rake"),
            moved("Retraits payés, points revenus", "withdrawal"),
            moved("Points vendus aux joueurs", "sale"),
            moved("Cadeaux et parrainage", "gift"),
            ...RARE.filter((name) => kinds[name].total !== 0).map((name) => moved(KINDS[name].filter, name)),
          ]}
          total={["Compte du site", count(site)]}
        />
      </div>

      <h2 className={cn(TITLE, "mb-2 px-1 lg:px-0")}>Ce que le site a reçu et donné</h2>
      <div className="mb-2">
        <Chips
          label="Sorte de mouvement"
          chips={[
            { label: "Tout", href: PATH, count: all, open: !kind },
            ...SITE_KINDS.filter((name) => !RARE.includes(name) || kinds[name].count > 0 || name === kind).map((name) => ({
              label: KINDS[name].filter,
              href: hrefWith(PATH, { sorte: name }),
              count: kinds[name].count,
              open: name === kind,
            })),
          ]}
        />
      </div>
      {rows.length === 0 ? (
        <NoResult filtered={kind !== undefined && all > 0} clearHref={PATH} icon="siteAccount" title="Rien pour l’instant" notFound="Rien de cette sorte" advice="Enlève le filtre pour tout voir.">
          Les recharges, les ventes, les cadeaux, les retraits payés et la part du site arrivent ici.
        </NoResult>
      ) : (
        <>
          <List
            label="Ce que le site a reçu et donné"
            rows={rows}
            rowKey={({ id }) => id}
            columns={[
              { title: "Mouvement", className: "w-[34%]", cell: (row) => what(row) },
              { title: "Cagnotte", className: "text-right tabular-nums", cell: (row) => (row.pot === null ? "" : count(row.pot)) },
              {
                title: "Versé aux gagnants",
                className: "text-right tabular-nums",
                cell: (row) => (row.pot === null ? "" : count(row.pot - row.amount)),
              },
              {
                title: "Points",
                className: "text-right",
                cell: (row) => (
                  <>
                    {amount(row)}
                    {row.rakeBps !== null && <span className="text-[#6b6380]"> ({rakeText(row.rakeBps)} %)</span>}
                  </>
                ),
              },
              { title: "Compte après", className: "text-right tabular-nums", cell: (row) => count(row.balance) },
              {
                title: "",
                className: "w-24 text-right",
                cell: (row) => (
                  <Link href={detail(row)} aria-label={`Détail : ${titleOf(row)}, ${about(row)}`} className={cn(BUTTON_MAUVE, SMALL)}>
                    Détail
                  </Link>
                ),
              },
            ]}
            block={(row) => (
              <Link href={detail(row)} className={cn("flex min-h-[66px] items-center gap-3 rounded-lg py-2", FOCUS)}>
                <span className="min-w-0 flex-1">{what(row, row.pot === null ? "" : `, cagnotte ${count(row.pot)}`)}</span>
                <span className="flex flex-col items-end">
                  {amount(row)}
                  <span className="text-[13.5px] whitespace-nowrap text-[#6b6380] tabular-nums">Compte : {count(row.balance)}</span>
                </span>
              </Link>
            )}
          />
          <Pager page={page} pageSize={PAGE_SIZE} total={total} href={(to) => hrefWith(PATH, { sorte: kind, page: to })} />
        </>
      )}
    </>
  );
}
