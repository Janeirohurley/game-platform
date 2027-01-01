import type { Metadata } from "next";

import { DepositRowActions } from "@/components/admin/deposit-row-actions";
import {
  BLOCK,
  Chips,
  count,
  Counter,
  EmptyBlock,
  LINES,
  List,
  PageHeader,
  Pager,
  Pill,
  points,
  Who,
  type Tone,
} from "@/components/admin/ui";
import { plural } from "@/components/profile/profile-shared";
import { wide } from "@/components/wallet/wallet-shared";
import { formatDate, startOfDay } from "@/lib/admin/format";
import { requireAdminSession } from "@/lib/admin/session";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { getBudget } from "@/lib/wallet/budget";
import { listDepositsAdmin, sumDeposits } from "@/lib/wallet/deposit-requests";
import { formatMoney } from "@/lib/wallet/money";
import { DEPOSIT_STATUSES, type DepositStatus } from "@/lib/wallet/points-types";
import { getWalletSettings } from "@/lib/wallet/settings";
import { cn } from "cn";

export const metadata: Metadata = { title: "Dépôts — Administration" };

const PAGE_SIZE = 20;
const PATH = "/admin/deposits";

const STATES: Record<DepositStatus, { label: string; chip: string; tone: Tone; empty: string }> = {
  pending: { label: "À vérifier", chip: "À vérifier", tone: "yellow", empty: "Aucun dépôt à vérifier" },
  received: { label: "Reçu", chip: "Reçus", tone: "green", empty: "Aucun dépôt reçu" },
  refused: { label: "Refusé", chip: "Refusés", tone: "red", empty: "Aucun dépôt refusé" },
  cancelled: { label: "Annulé", chip: "Annulés", tone: "grey", empty: "Aucun dépôt annulé" },
};

type Sums = Awaited<ReturnType<typeof sumDeposits>>;
const countOf = (sums: Sums) => sums.reduce((all, sum) => all + sum.count, 0);

/** The purchases paid outside the site: « Argent reçu » gives the points. */
export default async function AdminDepositsPage({ searchParams }: { searchParams: RawParams }) {
  await requireAdminSession();
  const { page, oneOf } = await readParams(searchParams);
  const status = oneOf("status", DEPOSIT_STATUSES);

  const [settings, budget, sums, today, list] = await Promise.all([
    getWalletSettings(),
    getBudget(),
    sumDeposits(),
    sumDeposits(startOfDay(0)),
    listDepositsAdmin({ status, page, pageSize: PAGE_SIZE }),
  ]);
  const of = (one?: DepositStatus) => (one ? sums.filter((sum) => sum.status === one) : sums);
  const money = (some: Sums) =>
    some.map((sum) => wide(formatMoney(sum.moneyMinor, sum.currency))).join(" et ") || formatMoney(0, settings.currency);
  const waiting = of("pending");

  const rows = list.map(({ deposit, userName, userImage, gamerTag, agentCode }) => ({
    ...deposit,
    name: gamerTag ?? userName,
    image: userImage,
    agentCode,
    money: wide(formatMoney(deposit.moneyMinor, deposit.moneyCurrency)),
    state: STATES[deposit.status],
  }));
  type Row = (typeof rows)[number];

  const who = (row: Row) => (
    <Who image={row.image} name={row.name}>
      {formatDate(row.createdAt)}
      {row.agentCode && `, agent ${row.agentCode}`}
    </Who>
  );
  const reference = (row: Row) => (
    <span className="block break-words">
      <strong>{row.reference}</strong>
      {row.payerNumber ? (
        <span className="block text-[13.5px] text-[#6b6380]">depuis {row.payerNumber}</span>
      ) : (
        row.agentCode && row.status === "pending" && <span className="block text-[13.5px] text-[#6b6380]">Argent en main, au bureau</span>
      )}
      {row.adminNote && <span className="block text-[13.5px] text-[#6b6380]">Raison du refus : {row.adminNote}</span>}
    </span>
  );
  const actions = (row: Row) =>
    row.status === "pending" && (
      <DepositRowActions
        id={row.id}
        name={row.name}
        money={row.money}
        points={points(row.amountMinor)}
        reference={row.reference}
        payer={row.payerNumber ?? "Au bureau, argent en main"}
      />
    );
  const fact = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-[#6b6380]">{label}</dt>
      <dd className="min-w-0 text-right font-semibold break-words">{value}</dd>
    </div>
  );

  return (
    <>
      <PageHeader
        title="Dépôts"
        subtitle="Regarde ton téléphone, pas une capture d’écran. Valide seulement si l’argent est arrivé."
        phoneSubtitle={waiting.length ? `${countOf(waiting)} à vérifier, ${money(waiting)} en tout` : "Rien à vérifier"}
      />

      <div className="mb-4 grid grid-cols-3 gap-4 max-lg:hidden">
        <Counter label="À vérifier" value={money(waiting)}>
          {plural(countOf(waiting), "demande")}
        </Counter>
        <Counter label="Reçu aujourd’hui" value={money(today)}>
          {plural(countOf(today), "dépôt")}
        </Counter>
        <Counter label="Budget du site" value={count(budget)}>
          points à vendre
        </Counter>
      </div>
      {!settings.contactInstructions.trim() && (
        <p className="mb-3 rounded-[14px] bg-[#fff0bf] px-4 py-3 text-[14.5px] leading-5 font-semibold text-[#6e4a00]">
          Les achats sont fermés : écris d’abord la consigne de paiement dans Tarifs.
        </p>
      )}

      <Chips
        label="État des dépôts"
        chips={[
          { label: "Tous", href: PATH, count: countOf(sums), open: !status },
          ...DEPOSIT_STATUSES.map((one) => ({
            label: STATES[one].chip,
            href: hrefWith(PATH, { status: one }),
            count: countOf(of(one)),
            open: one === status,
          })),
        ]}
      />

      <div className="mt-3 lg:mt-[11px]">
        {rows.length === 0 ? (
          <EmptyBlock icon="deposits" color="#12a35a" title={status ? STATES[status].empty : "Aucun dépôt"}>
            Quand un joueur appuie sur « J’ai payé », sa demande arrive ici.
          </EmptyBlock>
        ) : (
          <List
            label="Dépôts"
            rows={rows}
            rowKey={(row) => row.id}
            rowClass="h-[72px]"
            columns={[
              { title: "Joueur", className: "w-[22%]", cell: who },
              { title: "Argent", className: "text-right whitespace-nowrap", cell: (row) => <strong className="tabular-nums">{row.money}</strong> },
              { title: "Points", className: "text-right tabular-nums font-semibold", cell: (row) => count(row.amountMinor) },
              { title: "Référence", className: "w-[26%] pl-3 font-medium", cell: reference },
              { title: "État", cell: (row) => <Pill tone={row.state.tone}>{row.state.label}</Pill> },
              { title: "", className: "w-[220px]", cell: actions },
            ]}
            narrow={
              <ul className={cn(BLOCK, LINES, "px-3.5")}>
                {rows.map((row) => (
                  <li key={row.id} className="py-4">
                    <div className="flex items-center justify-between gap-3">
                      {who(row)}
                      <Pill tone={row.state.tone}>{row.state.label}</Pill>
                    </div>
                    <dl className="mt-3 grid gap-1 pl-12 text-[14.5px] leading-[21px]">
                      {fact("Argent", row.money)}
                      {fact("Points", count(row.amountMinor))}
                      {fact("Référence", reference(row))}
                    </dl>
                    {row.status === "pending" && <div className="mt-3">{actions(row)}</div>}
                  </li>
                ))}
              </ul>
            }
          />
        )}
        <Pager page={page} pageSize={PAGE_SIZE} total={countOf(of(status))} href={(to) => hrefWith(PATH, { status, page: to })} />
      </div>
    </>
  );
}
