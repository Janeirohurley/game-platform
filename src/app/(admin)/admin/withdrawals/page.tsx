import type { Metadata } from "next";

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
  Who,
  type Tone,
} from "@/components/admin/ui";
import { WithdrawalRowActions } from "@/components/admin/withdrawal-row-actions";
import { wide } from "@/components/wallet/wallet-shared";
import { plural } from "@/components/profile/profile-shared";
import { agoText, formatDate, formatDay } from "@/lib/admin/format";
import { requireAdminSession } from "@/lib/admin/session";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { withdrawalTotals } from "@/lib/admin/withdrawal-totals";
import { payoutText } from "@/lib/wallet/prices";
import { getWalletSettings } from "@/lib/wallet/settings";
import {
  listWithdrawalRequestsAdmin,
  sumWithdrawals,
  type WithdrawalFilter,
} from "@/lib/wallet/withdrawal-requests";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Retraits — Administration",
};

const PAGE_SIZE = 20;
const PATH = "/admin/withdrawals";

const STATES: Record<string, { label: string; tone: Tone }> = {
  pending: { label: "À vérifier", tone: "yellow" },
  approved: { label: "À payer", tone: "mauve" },
  paid: { label: "Payé", tone: "green" },
  rejected: { label: "Refusé", tone: "red" },
};

const CHIPS: { filter: Exclude<WithdrawalFilter, "handle">; label: string }[] = [
  { filter: "all", label: "Tous" },
  { filter: "pending", label: "À vérifier" },
  { filter: "approved", label: "À payer" },
  { filter: "paid", label: "Payés" },
  { filter: "rejected", label: "Refusés" },
];

/**
 * The withdrawal queue. A request already took the points; paying happens
 * outside the application, then « C’est payé » closes it.
 */
export default async function AdminWithdrawalsPage({ searchParams }: { searchParams: RawParams }) {
  await requireAdminSession();
  const { page, oneOf } = await readParams(searchParams);
  const filter = oneOf("status", ["pending", "approved", "paid", "rejected"]) ?? "all";

  const settings = await getWalletSettings();
  const totals = withdrawalTotals(await sumWithdrawals(), settings);
  const queue = await listWithdrawalRequestsAdmin({ filter, page, pageSize: PAGE_SIZE });
  const total =
    filter === "all" ? CHIPS.slice(1).reduce((sum, chip) => sum + totals[chip.filter as "paid"].count, 0) : totals[filter].count;

  const rows = queue.map(({ request, userName, userImage, gamerTag, frozen }) => ({
    ...request,
    name: gamerTag ?? userName,
    image: userImage,
    frozen,
    money: wide(payoutText(request, settings)),
    fixed: request.payoutMinor !== null,
    open: request.status === "pending" || request.status === "approved",
    state: STATES[request.status] ?? { label: request.status, tone: "grey" as const },
  }));
  type Row = (typeof rows)[number];

  const where = (row: Row) => (
    <span className="block break-words">
      {row.userNote ?? (row.open ? <span className="text-[#a92318]">Rien d’écrit : demande au joueur</span> : <span className="text-[#6b6380]">Rien d’écrit</span>)}
      {row.status === "paid" && row.paidAt && (
        <span className="block text-[13.5px] text-[#6b6380]">Payé le {formatDay(row.paidAt)}</span>
      )}
      {row.adminNote && (
        <span className="block text-[13.5px] text-[#6b6380]">Raison du refus : {row.adminNote}</span>
      )}
    </span>
  );
  const actions = (row: Row) =>
    row.open && (
      <WithdrawalRowActions
        requestId={row.id}
        approved={row.status === "approved"}
        name={row.name}
        amount={row.amountMinor}
        account={row.userId}
        frozen={row.frozen}
      />
    );
  const who = (row: Row) => (
    <Who image={row.image} name={row.name}>
      {formatDate(row.createdAt)}
    </Who>
  );
  const fact = (label: string, value: React.ReactNode, strong?: boolean) => (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-[#6b6380]">{label}</dt>
      <dd className={cn("min-w-0 text-right font-semibold break-words", strong && "text-base font-bold")}>{value}</dd>
    </div>
  );
  const block = (row: Row) => (
    <li key={row.id} className="py-4">
      <div className="flex items-center justify-between gap-3">
        {who(row)}
        <Pill tone={row.state.tone}>{row.state.label}</Pill>
      </div>
      <dl className="mt-3 grid gap-1 pl-12 text-[14.5px] leading-[21px]">
        {fact("À payer", row.money, true)}
        {fact("Points retirés", count(row.amountMinor))}
        {fact("Où payer", where(row))}
      </dl>
      {row.open && <div className="mt-3">{actions(row)}</div>}
    </li>
  );
  const blocks = (list: Row[]) => list.length > 0 && <ul className={cn(BLOCK, LINES, "px-3.5")}>{list.map(block)}</ul>;
  const done = blocks(rows.filter((row) => !row.open));
  const href = (to: number) => hrefWith(PATH, { status: filter === "all" ? "" : filter, page: to });

  return (
    <>
      <PageHeader
        title="Retraits"
        subtitle="Les points sont retirés du solde dès la demande. Un refus les rend."
        phoneSubtitle={totals.handle.count ? `${totals.handle.count} à traiter, ${totals.handle.money} en tout` : "Rien à traiter"}
      />

      <div className="mb-4 grid grid-cols-3 gap-4 max-lg:hidden">
        <Counter label="En tout, à traiter" value={totals.handle.money}>
          {plural(totals.handle.count, "demande")}
        </Counter>
        <Counter label="En attente de ta réponse" value={count(totals.pending.count)}>
          {totals.pending.oldest ? `la plus vieille : ${agoText(totals.pending.oldest)}` : "aucune"}
        </Counter>
        <Counter label="Accepté, pas encore payé" value={count(totals.approved.count)}>
          {totals.approved.money}
        </Counter>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="max-w-full min-w-0">
          <Chips
            label="État des demandes"
            chips={CHIPS.map((chip) => ({
              label: chip.label,
              href: hrefWith(PATH, { status: chip.filter === "all" ? "" : chip.filter }),
              count: chip.filter === "all" ? CHIPS.slice(1).reduce((sum, { filter: one }) => sum + totals[one as "paid"].count, 0) : totals[chip.filter].count,
              open: chip.filter === filter,
            }))}
          />
        </div>
        <p className="text-[14.5px] text-[#6b6380] max-lg:hidden">
          1. Accepte 2. Paie hors du site 3. Appuie sur « C’est payé »
        </p>
      </div>
      {totals.handle.count > 0 && (
        <p className="mt-2.5 rounded-[14px] bg-[#fff0bf] px-4 py-3 text-[14.5px] leading-5 font-semibold text-[#6e4a00] lg:hidden">
          Accepte, paie hors du site, puis appuie sur « C’est payé ».
        </p>
      )}

      <div className="mt-3 lg:mt-[11px]">
        {rows.length === 0 ? (
          <EmptyBlock
            icon="withdrawals"
            color="#12a35a"
            title={filter === "all" ? "Aucun retrait" : filter === "paid" ? "Aucun retrait payé" : filter === "rejected" ? "Aucun retrait refusé" : "Aucun retrait à traiter"}
          >
            {filter === "pending" || filter === "approved"
              ? "Tout est fait. Les anciens sont dans « Payés »."
              : "Les demandes des joueurs arrivent ici."}
          </EmptyBlock>
        ) : (
          <List
            label="Demandes de retrait"
            rows={rows}
            rowKey={(row) => row.id}
            rowClass="h-[72px]"
            columns={[
              { title: "Joueur", className: "w-[19%]", cell: who },
              {
                title: "À payer",
                className: "text-right whitespace-nowrap",
                cell: (row) => (
                  <>
                    <strong className="block tabular-nums">{row.money}</strong>
                    <span className="text-[13.5px] text-[#6b6380]">{row.fixed ? "fixé à la demande" : "pas fixé à la demande"}</span>
                  </>
                ),
              },
              { title: "Points", className: "text-right tabular-nums font-semibold", cell: (row) => count(row.amountMinor) },
              { title: "Où payer", className: "w-[26%] pl-3 font-medium", cell: where },
              { title: "État", cell: (row) => <Pill tone={row.state.tone}>{row.state.label}</Pill> },
              { title: "", className: "w-[210px]", cell: actions },
            ]}
            narrow={
              <>
                {blocks(rows.filter((row) => row.open))}
                {done && <h2 className="mt-4 mb-2.5 px-1 text-[17px] font-bold first:mt-0">Déjà traités</h2>}
                {done}
              </>
            }
          />
        )}
        <Pager page={page} pageSize={PAGE_SIZE} total={total} href={href} />
      </div>
    </>
  );
}
