import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AgentSwitch, GiveCash } from "@/components/admin/agent-actions";
import { BLOCK, count, Counter, EmptyBlock, List, PageHeader, Pager, points, TITLE } from "@/components/admin/ui";
import { signedPoints, wide } from "@/components/wallet/wallet-shared";
import { formatDate, formatDay } from "@/lib/admin/format";
import { requireAdminSession } from "@/lib/admin/session";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { listAgentsAdmin } from "@/lib/agents/agents";
import { getCashRequest, listOperations, type OperationRow } from "@/lib/agents/operations";
import { nextPayday } from "@/lib/agents/rules";
import { getAgentSettings } from "@/lib/agents/settings";
import { rangeOf } from "@/lib/leaderboard/periods";
import { formatMoney } from "@/lib/wallet/money";
import { getWalletSettings } from "@/lib/wallet/settings";
import { cn } from "cn";

export const metadata: Metadata = { title: "Agent — Administration" };

const PAGE_SIZE = 20;
const KINDS = { deposit: "Dépôt", withdrawal: "Retrait", cash_out: "Argent du bureau" };

export default async function AdminAgentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: RawParams }) {
  await requireAdminSession();
  const [{ id }, { page }] = await Promise.all([params, readParams(searchParams)]);
  const [[row], cash, { rows, total }, settings, prices] = await Promise.all([
    listAgentsAdmin(new Date(rangeOf("jour", new Date().getTime()).start), id),
    getCashRequest(id),
    listOperations(id, { page, pageSize: PAGE_SIZE }),
    getAgentSettings(),
    getWalletSettings(),
  ]);
  if (!row?.agent.code) notFound();
  const { agent, name } = row;
  const money = (minor: number, currency = prices.currency) => wide(formatMoney(minor, currency));
  const active = agent.status === "active";
  const moved = (one: OperationRow) => signedPoints(one.kind === "withdrawal" ? one.agentPoints : -one.agentPoints);
  const commission = (one: OperationRow) => (one.kind === "cash_out" ? "—" : `+${count(one.commission)}`);

  return (
    <>
      <PageHeader title={name} subtitle={`${active ? "En service" : "Suspendu"}, code ${agent.code}, ${agent.town}, ${agent.place}`}>
        <AgentSwitch id={id} name={name} active={active} />
      </PageHeader>
      <p className="mb-3 px-1 text-[15px] leading-6 break-words text-[#6b6380] lg:mb-4 lg:px-0">
        {agent.fullName}, {agent.phone}, {row.email}, demande du {formatDay(agent.createdAt)}
      </p>
      <div className="mb-3 grid grid-cols-2 gap-2 lg:mb-4 lg:grid-cols-3 lg:gap-4">
        <Counter label="Ses points" value={count(row.points)}>
          {prices.buyMinorPerPoint !== null && money(row.points * prices.buyMinorPerPoint)}
        </Counter>
        <Counter label="Commissions" value={points(row.due)}>
          {settings.payday && `prochain paiement le ${formatDay(nextPayday(settings.payday))}`}
        </Counter>
        <Counter label="Aujourd’hui" value={money(row.deposits + row.withdrawals)} className="max-lg:col-span-2">
          dépôts et retraits
        </Counter>
      </div>

      {cash && (
        <section className={cn(BLOCK, "mb-3 px-4 py-3.5 lg:mb-4 lg:px-[19px]")}>
          <h2 className={TITLE}>{name} vient chercher du cash</h2>
          <p className="mt-2 flex flex-wrap items-center justify-between gap-x-4 rounded-xl bg-[#fff0bf] px-4 py-2.5 text-[15.5px]">
            <span>Donne-lui, puis demande son code</span>
            <strong className="text-xl">{money(cash.moneyMinor, cash.currency)}</strong>
          </p>
          <p className="mt-2 text-[15px] text-[#6b6380]">Ses {points(cash.points)} reviennent au site.</p>
          <GiveCash key={cash.id} agentId={id} id={cash.id} />
        </section>
      )}

      {rows.length === 0 ? (
        <EmptyBlock icon="agents" color="#0f766e" title="Aucune opération">
          Ses dépôts et ses retraits avec les joueurs s’affichent ici.
        </EmptyBlock>
      ) : (
        <List
          label="Opérations"
          rows={rows}
          rowKey={(one) => one.id}
          columns={[
            {
              title: "Opération",
              cell: (one) => (
                <>
                  <strong className="block">{KINDS[one.kind]}</strong>
                  <span className="text-[13.5px] text-[#6b6380]">{formatDate(one.doneAt)}</span>
                </>
              ),
            },
            { title: "Joueur", cell: (one) => one.player ?? "—" },
            { title: "Argent", className: "text-right whitespace-nowrap tabular-nums", cell: (one) => money(one.moneyMinor, one.currency) },
            { title: "Points", className: "text-right tabular-nums", cell: moved },
            { title: "Commission", className: "text-right tabular-nums", cell: commission },
          ]}
          block={(one) => (
            <div className="flex items-center justify-between gap-4 py-3.5">
              <p className="min-w-0">
                <strong className="block break-words">
                  {KINDS[one.kind]}
                  {one.player && `, ${one.player}`}
                </strong>
                <span className="text-[13.5px] text-[#6b6380]">
                  {formatDate(one.doneAt)}, {money(one.moneyMinor, one.currency)}
                </span>
              </p>
              <p className="text-right">
                <strong className="block tabular-nums">{moved(one)}</strong>
                <span className="text-[13.5px] text-[#6b6380]">commission {commission(one)}</span>
              </p>
            </div>
          )}
        />
      )}
      <Pager page={page} pageSize={PAGE_SIZE} total={total} href={(to) => hrefWith(`/admin/agents/${id}`, { page: to })} />
    </>
  );
}
