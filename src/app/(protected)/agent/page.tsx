import type { Metadata } from "next";
import { Lock } from "lucide-react";
import Link from "next/link";

import { AgentCard, AgentFrame } from "@/components/agents/agent-frame";
import { QrCode } from "@/components/agents/agent-client";
import { ReceiveButton } from "@/components/agents/agent-forms";
import { GREY, Line, money, Warning } from "@/components/agents/agent-shared";
import { AgentScan } from "@/components/agents/scan-button";
import { FOCUS } from "@/components/arcade-styles";
import { ThreePiles } from "@/components/coins";
import { AutoRefresh } from "@/components/leaderboard/auto-refresh";
import { plural } from "@/components/profile/profile-shared";
import { CARD_TITLE, count, LILITA, LINES, Pill, points } from "@/components/wallet/wallet-shared";
import { formatDate } from "@/lib/admin/format";
import { getAgentNumbers, listOperations, listPaidCommissions, type OperationRow } from "@/lib/agents/operations";
import { requireAgent } from "@/lib/agents/page";
import { nextPayday } from "@/lib/agents/rules";
import { rakeText } from "@/lib/games/paid";
import { TIME_ZONE } from "@/lib/leaderboard/periods";
import { cn } from "cn";

export const metadata: Metadata = { title: "Espace agent" };

const VIEWS = [
  ["", "Aujourd’hui"],
  ["commissions", "Commissions"],
  ["operations", "Opérations"],
] as const;
const PAGE_SIZE = 20;

const KINDS = { deposit: "Dépôt", withdrawal: "Retrait", cash_out: "Argent du bureau" };
const longDay = (date: Date) => new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: TIME_ZONE }).format(date);

function Operations({ rows }: { rows: OperationRow[] }) {
  if (rows.length === 0) return <p className={cn(GREY, "mt-3 text-[15px] lg:text-[17px]")}>Aucune opération pour le moment.</p>;
  return (
    <ul className={cn(LINES, "mt-1")}>
      {rows.map((row) => (
        <li key={row.id} className="flex items-center justify-between gap-4 py-3">
          <p className="min-w-0">
            <strong className="block text-base leading-5 break-words lg:text-[18px]">
              {KINDS[row.kind]}
              {row.player && `, ${row.player}`}
            </strong>
            <span className={cn(GREY, "block text-[14px] leading-5 lg:text-[16px]")}>
              {formatDate(row.doneAt)}, {money(row.moneyMinor, row.currency)}, {row.kind === "withdrawal" ? "+" : "−"}
              {points(row.agentPoints)}
            </span>
          </p>
          {row.kind !== "cash_out" && <Pill tone="good">{`+ ${count(row.commission)}`}</Pill>}
        </li>
      ))}
    </ul>
  );
}

const BIG = cn("rounded-[20px] px-4 py-3.5 text-[#14102b] transition-transform active:translate-y-0.5 motion-reduce:transition-none", FOCUS);

export default async function AgentPage({ searchParams }: { searchParams: Promise<{ vue?: string | string[]; page?: string | string[] }> }) {
  const { agent, open, stopped, closed } = await requireAgent();
  const params = await searchParams;
  const view = VIEWS.find(([id]) => id === params.vue)?.[0] ?? "";
  const page = /^\d{1,4}$/.test(String(params.page)) ? Math.max(1, Number(params.page)) : 1;
  const [numbers, operations, paid] = await Promise.all([
    getAgentNumbers(agent.userId),
    listOperations(agent.userId, view === "operations" ? { page, pageSize: PAGE_SIZE } : { page: 1, pageSize: 5 }),
    view === "commissions" ? listPaidCommissions(agent.userId) : [],
  ]);
  const worth = (amount: number) => (open ? money(amount * open.prices.buyMinorPerPoint, open.prices.currency) : null);
  const payday = open && nextPayday(open.settings.payday);
  const more = (to: number, label: string) => (
    <Link href={`/agent?vue=operations&page=${to}`} className="flex min-h-11 items-center rounded-lg font-bold text-[#5b3fd0] outline-[#5b3fd0] hover:underline focus-visible:outline-3">
      {label}
    </Link>
  );

  return (
    <AgentFrame title="Espace agent">
      <AutoRefresh seconds={5} />
      <nav aria-label="Espace agent" className="flex rounded-full bg-[#271c56] p-1">
        {VIEWS.map(([id, label]) => (
          <Link
            key={id}
            href={id ? `/agent?vue=${id}` : "/agent"}
            aria-current={view === id ? "page" : undefined}
            className={cn(
              "flex h-10 grow items-center justify-center rounded-full px-2 text-[14.5px] font-semibold aria-[current=page]:bg-[#ffd54a] aria-[current=page]:font-bold aria-[current=page]:text-[#14102b] lg:h-11 lg:text-[17px]",
              FOCUS,
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
      {stopped && <Warning>{stopped}</Warning>}

      {view === "" && (
        <>
          <p className="flex items-center justify-between gap-4 rounded-[18px] bg-[#f1edfb] px-5 py-3 text-[#14102b]">
            <span className="text-[16px] leading-5 lg:text-[18px]">
              Ton code agent
              <span className={cn(GREY, "block text-[14px]")}>À donner aux joueurs</span>
            </span>
            <strong className={cn(LILITA, "text-[32px] leading-10 font-normal lg:text-[40px]")}>{agent.code}</strong>
          </p>
          <AgentScan className="mt-0 h-[58px] bg-[#ffd54a] text-[17px] shadow-[0_5px_0_#b87c00] hover:bg-[#ffdf75]" />
          <details className="rounded-[18px] bg-white px-5 text-[#14102b]">
            <summary className="flex min-h-[54px] cursor-pointer items-center justify-center rounded-lg text-[16px] font-bold text-[#432a9c] outline-[#5b3fd0] focus-visible:outline-3 lg:text-[18px]">Montrer mon QR code</summary>
            <div className="pb-5 text-center">
              <p className={cn(GREY, "text-[15px] leading-5 lg:text-[17px]")}>Pour un retrait : le joueur le scanne, puis il écrit ses points.</p>
              <QrCode path={`/wallet?tab=withdraw&agent=${agent.code}`} label={`QR code de l’agent ${agent.code}`} />
            </div>
          </details>
          <div className="text-center">
            <ThreePiles className="mx-auto w-40" />
            <p className="mt-1.5 text-[16px] text-[#cfc4f3] lg:text-[18px]">Tes points à vendre</p>
            <p className={cn(LILITA, "text-[52px] leading-[58px] text-[#ffd54a] lg:text-[70px] lg:leading-[76px]")}>{count(numbers.balance)}</p>
            {open && <p className="text-[16px] text-[#cfc4f3] lg:text-[18px]">valent {worth(numbers.balance)}</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ["/agent/depot", "Dépôt", closed.includes("deposit:agent") ? null : "Un joueur te donne de l’argent"],
                ["/agent/retrait", "Retrait", closed.includes("withdrawal:agent") ? null : "Un joueur veut son argent"],
                ["/agent/points", "Plus de points", "Demander un approvisionnement"],
                ["/agent/cash", "Du cash", "Rendre des points au bureau"],
              ] as const
            ).map(([href, title, text], index) => (
              <Link key={href} href={href} className={cn(BIG, index < 2 && text ? "bg-linear-to-b from-[#ffd54a] to-[#f6b71c] shadow-[0_5px_0_#b87c00]" : "bg-[#ece7f7] shadow-[0_5px_0_#c4bbe0]")}>
                <span className={cn(LILITA, "block text-[22px] leading-7 lg:text-[26px]")}>
                  {title}
                  {!text && <Lock aria-hidden="true" strokeWidth={2.6} className="ml-2 inline size-5 align-[-2px] text-[#c9281a]" />}
                </span>
                <span className="block text-[14px] leading-[18px] lg:text-[16px] lg:leading-5">{text ?? "Fermé"}</span>
              </Link>
            ))}
          </div>
          <AgentCard className="pt-3 pb-3 lg:pt-5 lg:pb-5">
            <Line label={payday ? `Commissions, ${longDay(payday)}` : "Commissions"} tone="green">
              + {points(numbers.earned)}
            </Line>
            <Operations rows={operations.rows} />
          </AgentCard>
        </>
      )}

      {view === "commissions" && (
        <>
          <div className="text-center">
            <p className="text-[16px] text-[#cfc4f3] lg:text-[18px]">Gagnées, pas encore reçues</p>
            <p className={cn(LILITA, "text-[52px] leading-[58px] text-[#ffd54a] lg:text-[70px] lg:leading-[76px]")}>{count(numbers.earned)}</p>
            <p className="text-[16px] text-[#cfc4f3] lg:text-[18px]">
              {numbers.earned < 2 ? "point" : "points"}
              {open && `, soit ${worth(numbers.earned)}`}
            </p>
          </div>
          <AgentCard>
            {payday && numbers.earned > numbers.ready && <Warning>Tu pourras recevoir {numbers.ready ? "le reste " : "tout "}{longDay(payday)}.</Warning>}
            <ReceiveButton ready={numbers.ready} />
          </AgentCard>
          <AgentCard>
            <h2 className={CARD_TITLE}>D’où elles viennent</h2>
            <dl className={cn(LINES, "mt-1")}>
              {(
                [
                  ["Dépôts", numbers.depositCount, numbers.deposits, open?.settings.depositBps],
                  ["Retraits", numbers.withdrawalCount, numbers.withdrawals, open?.settings.withdrawalBps],
                ] as const
              ).map(([title, number, sum, part]) => (
                <div key={title} className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-base font-bold lg:text-[18px]">
                    {title}
                    <span className={cn(GREY, "block text-[14px] font-medium lg:text-[16px]")}>
                      {plural(number, "opération")}
                      {part !== undefined && `, ${rakeText(part)} % aujourd’hui`}
                    </span>
                  </dt>
                  <dd className="text-[17px] font-bold">+ {count(sum)}</dd>
                </div>
              ))}
            </dl>
          </AgentCard>
          {paid.length > 0 && (
            <AgentCard>
              <h2 className={CARD_TITLE}>Déjà reçues</h2>
              <ul className={cn(LINES, "mt-1")}>
                {paid.map((one) => (
                  <li key={one.at.getTime()} className="flex items-center justify-between gap-4 py-3">
                    <p>
                      <strong className="block text-base lg:text-[18px]">{points(one.points)}</strong>
                      <span className={cn(GREY, "text-[14px] lg:text-[16px]")}>{longDay(one.at)}</span>
                    </p>
                    <Pill tone="good">Reçues</Pill>
                  </li>
                ))}
              </ul>
            </AgentCard>
          )}
        </>
      )}

      {view === "operations" && (
        <AgentCard>
          <h2 className={CARD_TITLE}>{plural(operations.total, "opération")}</h2>
          <Operations rows={operations.rows} />
          <div className="mt-2 flex justify-between">
            <span>{page > 1 && more(page - 1, "Plus récentes")}</span>
            <span>{page * PAGE_SIZE < operations.total && more(page + 1, "Plus anciennes")}</span>
          </div>
        </AgentCard>
      )}
    </AgentFrame>
  );
}
