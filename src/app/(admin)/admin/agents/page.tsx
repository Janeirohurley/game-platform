import type { Metadata } from "next";
import Link from "next/link";

import { AgentRequestActions } from "@/components/admin/agent-actions";
import { BLOCK, BUTTON_MAUVE, count, Counter, EmptyBlock, LINES, List, PageHeader, Pill, points, SMALL, TITLE, Who } from "@/components/admin/ui";
import { plural } from "@/components/profile/profile-shared";
import { wide } from "@/components/wallet/wallet-shared";
import { formatDate, formatDay } from "@/lib/admin/format";
import { requireAdminSession } from "@/lib/admin/session";
import { listAgentsAdmin } from "@/lib/agents/agents";
import { nextPayday } from "@/lib/agents/rules";
import { getAgentSettings } from "@/lib/agents/settings";
import { rangeOf } from "@/lib/leaderboard/periods";
import { formatMoney } from "@/lib/wallet/money";
import { getWalletSettings } from "@/lib/wallet/settings";
import { cn } from "cn";

export const metadata: Metadata = { title: "Agents — Administration" };

export default async function AdminAgentsPage() {
  await requireAdminSession();
  const [all, settings, { currency }] = await Promise.all([
    listAgentsAdmin(new Date(rangeOf("mois", new Date().getTime()).start)),
    getAgentSettings(),
    getWalletSettings(),
  ]);
  type Row = (typeof all)[number];
  const requests = all.filter(({ agent }) => agent.status === "pending");
  const working = all.filter(({ agent }) => agent.status === "active" || agent.status === "suspended");
  const suspended = working.filter(({ agent }) => agent.status === "suspended").length;
  const sum = (value: (row: Row) => number) => working.reduce((total, row) => total + value(row), 0);
  const money = (minor: number) => wide(formatMoney(minor, currency));

  const who = (row: Row) => (
    <Who image={row.image} name={row.name}>
      {row.agent.town}
    </Who>
  );
  const openLink = (row: Row) => (
    <Link href={`/admin/agents/${row.agent.userId}`} aria-label={`Ouvrir la fiche de ${row.name}`} className={cn(BUTTON_MAUVE, SMALL)}>
      Ouvrir
    </Link>
  );
  const state = (row: Row) => (row.agent.status === "active" ? <Pill tone="green">En service</Pill> : <Pill tone="red">Suspendu</Pill>);

  return (
    <>
      <PageHeader title="Agents" subtitle="Chaque candidat a déjà un compte neuf, sans parrain et sans partie jouée." phoneSubtitle={requests.length ? `${plural(requests.length, "demande")} à lire` : "Aucune demande"} />
      {!settings.open && (
        <p className="mb-3 rounded-[14px] bg-[#fff0bf] px-4 py-3 text-[14.5px] leading-5 font-semibold text-[#6e4a00] lg:mb-4">
          Les agents sont fermés.{" "}
          <Link href="/admin/reglages-agents" className="underline">
            Remplis les réglages pour ouvrir.
          </Link>
        </p>
      )}
      <div className="mb-3 grid grid-cols-2 gap-2 lg:mb-4 lg:grid-cols-3 lg:gap-4">
        <Counter label="Agents en service" value={count(working.length - suspended)}>
          {plural(suspended, "suspendu")}
        </Counter>
        <Counter label="Points chez eux" value={count(sum(({ points }) => points))}>
          déjà payés
        </Counter>
        <Counter label="Commissions à verser" value={points(sum(({ due }) => due))} className="max-lg:col-span-2">
          {settings.payday ? `prochain paiement le ${formatDay(nextPayday(settings.payday))}` : "jour pas encore choisi"}
        </Counter>
      </div>

      {requests.length > 0 && (
        <section className={cn(BLOCK, "mb-3 px-4 pt-3 pb-1 lg:mb-4 lg:px-[19px]")}>
          <h2 className={TITLE}>{plural(requests.length, "demande")}</h2>
          <ul className={cn(LINES, "mt-1")}>
            {requests.map((row) => (
              <li key={row.agent.userId} className="grid items-center gap-3 py-3.5 lg:grid-cols-[1.1fr_1.4fr_auto]">
                <Who image={row.image} name={row.name}>
                  {row.agent.fullName}, {formatDate(row.agent.createdAt)}
                </Who>
                <p className="min-w-0 text-[15px] leading-5 max-lg:pl-12">
                  <strong className="block break-words">
                    {row.agent.town}, {row.agent.place}
                  </strong>
                  <span className="text-[13.5px] break-words text-[#6b6380]">
                    {row.agent.phone}, conditions acceptées
                  </span>
                </p>
                <AgentRequestActions id={row.agent.userId} name={row.name} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {working.length === 0 ? (
        <EmptyBlock icon="agents" color="#0f766e" title="Aucun agent">
          Les demandes viennent de la page « Devenir agent », en bas du site.
        </EmptyBlock>
      ) : (
        <List
          label="Agents"
          rows={working}
          rowKey={(row) => row.agent.userId}
          columns={[
            { title: "Agent", className: "w-[24%]", cell: who },
            { title: "Code", cell: (row) => <strong>{row.agent.code}</strong> },
            { title: "État", cell: state },
            { title: "Points", className: "text-right tabular-nums", cell: (row) => count(row.points) },
            { title: "Dépôts du mois", className: "text-right whitespace-nowrap tabular-nums", cell: (row) => money(row.deposits) },
            { title: "Retraits du mois", className: "text-right whitespace-nowrap tabular-nums", cell: (row) => money(row.withdrawals) },
            { title: "Commission", className: "text-right tabular-nums", cell: (row) => count(row.due) },
            { title: "", className: "w-[96px] text-right", cell: openLink },
          ]}
          block={(row) => (
            <div className="py-4">
              <div className="flex items-center justify-between gap-3">
                {who(row)}
                {state(row)}
              </div>
              <dl className="mt-3 grid gap-1 pl-12 text-[14.5px] leading-[21px]">
                {[
                  ["Code", row.agent.code],
                  ["Points", count(row.points)],
                  ["Dépôts du mois", money(row.deposits)],
                  ["Retraits du mois", money(row.withdrawals)],
                  ["Commission", count(row.due)],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-4">
                    <dt className="text-[#6b6380]">{label}</dt>
                    <dd className="font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 grid">{openLink(row)}</div>
            </div>
          )}
        />
      )}
    </>
  );
}
