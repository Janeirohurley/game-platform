import type { ReactNode } from "react";
import Link from "next/link";

import { Filters, SearchField, SelectField } from "@/components/admin/filters";
import {
  BUTTON_MAUVE,
  Dot,
  FOCUS,
  List,
  NameLines,
  NoResult,
  PageHeader,
  Pager,
  Pill,
  SMALL,
  Who,
  type Tone,
} from "@/components/admin/ui";
import { kindLabel, OTHER_TYPES, signedPoints, STATUSES, statusOf, TYPES } from "@/components/wallet/wallet-shared";
import { formatDate } from "@/lib/admin/format";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { listTransactionsAdmin, type AdminMovement } from "@/lib/admin/wallet-queries";
import { WALLET_TRANSACTION_STATUSES, WALLET_TRANSACTION_TYPES } from "@/lib/wallet/constants";
import { cn } from "cn";

const PAGE_SIZE = 20;
const PATH = "/admin/transactions";

const TONES: Record<ReturnType<typeof statusOf>["tone"], Tone> = {
  wait: "yellow",
  good: "green",
  bad: "red",
  plain: "mauve",
};

export function MovementState({ status }: { status: string }) {
  const { label, tone } = statusOf(status);
  return <Pill tone={TONES[tone]}>{label}</Pill>;
}

/** « Retrait », « Points retirés », « Entrée, partie n° 12 » */
export function movementName({ tx, delta, matchNumber }: Pick<AdminMovement, "tx" | "delta" | "matchNumber">): string {
  if (matchNumber > 0) {
    const name =
      tx.type === "refund" ? "Entrée rendue" : tx.type === "payout" ? "Partie gagnée" : kindLabel(tx.type, delta, tx.metadata);
    return `${name}, partie n° ${matchNumber}`;
  }
  if (tx.type === "recharge" && delta < 0) return "Recharge enlevée";
  return tx.type === "adjustment" && delta <= 0 && kindLabel(tx.type, delta, tx.metadata) === TYPES.adjustment ? "Points retirés" : kindLabel(tx.type, delta, tx.metadata);
}

const TYPE_LABELS: Record<string, string> = { ...TYPES, ...OTHER_TYPES, adjustment: "Points retirés" };

/** The filters of the address, and the address of the list with them. */
export async function movementFilters(searchParams: RawParams) {
  const { page, text, oneOf } = await readParams(searchParams);
  const filters = {
    search: text("q"),
    type: oneOf("type", WALLET_TRANSACTION_TYPES),
    status: oneOf("status", WALLET_TRANSACTION_STATUSES),
  };
  const address = { q: filters.search, type: filters.type, status: filters.status };
  return { filters, page, href: (to = page, path = PATH) => hrefWith(path, { ...address, page: to }) };
}

/** The player, or the site for the movements between its own accounts. */
function Owner({ row, name = row.name, children }: { row: AdminMovement; name?: string; children?: ReactNode }) {
  if (row.tx.walletId) {
    return (
      <Who image={row.image} robot={row.isBot ?? false} name={name}>
        {children}
      </Who>
    );
  }
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Dot icon="siteAccount" color="#5b3fd0" className="size-[38px] lg:size-[38px]" />
      <NameLines name={name}>{children}</NameLines>
    </span>
  );
}

export async function Movements({ searchParams }: { searchParams: RawParams }) {
  const { filters, page, href } = await movementFilters(searchParams);
  const { rows, total } = await listTransactionsAdmin({ ...filters, page, pageSize: PAGE_SIZE });
  const detail = ({ tx }: AdminMovement) => href(page, `${PATH}/${tx.id}`);

  // A movement which did not go through moved nothing: its amount stays grey.
  const amount = ({ tx, delta }: AdminMovement) => (
    <strong className={cn("whitespace-nowrap tabular-nums", delta > 0 && "text-[#0a7540]", delta === 0 && "text-[#6b6380]")}>
      {signedPoints(delta || (tx.type === "withdrawal" || tx.type === "stake" ? -tx.grossAmount : tx.grossAmount))}
    </strong>
  );

  return (
    <>
      <PageHeader
        title="Mouvements"
        subtitle="Tous les points qui entrent et sortent des soldes, et du compte du site."
        phoneSubtitle="Tous les points qui entrent et sortent"
      />

      <Filters action={PATH} className="mb-3 grid grid-cols-2 gap-2 lg:mb-4 lg:max-w-[812px] lg:grid-cols-[minmax(0,380fr)_minmax(0,200fr)_minmax(0,200fr)] lg:gap-4">
        <SearchField value={filters.search} placeholder="Joueur, adresse mail ou numéro" className="max-lg:col-span-2" />
        <SelectField
          name="type"
          label="Type"
          value={filters.type ?? ""}
          options={[
            { value: "", label: "Tous les types" },
            ...WALLET_TRANSACTION_TYPES.map((type) => ({ value: type, label: TYPE_LABELS[type] ?? type })),
          ]}
        />
        <SelectField
          name="status"
          label="État"
          value={filters.status ?? ""}
          options={[
            { value: "", label: "Tous les états" },
            ...WALLET_TRANSACTION_STATUSES.map((status) => ({ value: status, label: STATUSES[status].label })),
          ]}
        />
      </Filters>

      {rows.length === 0 ? (
        <NoResult
          filtered={Boolean(filters.search || filters.type || filters.status)}
          clearHref={PATH}
          icon="movements"
          title="Aucun mouvement"
          notFound="Aucun mouvement trouvé"
        >
          Les points ajoutés, joués et retirés arrivent ici.
        </NoResult>
      ) : (
        <>
          <List
            label="Mouvements"
            rows={rows}
            rowKey={({ tx }) => tx.id}
            rowClass="h-[60px]"
            columns={[
              { title: "Joueur", className: "w-[24%]", cell: (row) => <Owner row={row} /> },
              { title: "Quoi", className: "font-semibold", cell: movementName },
              { title: "Points", className: "text-right", cell: amount },
              { title: "Quand", className: "pl-8 text-[#6b6380]", cell: ({ tx }) => formatDate(tx.createdAt) },
              { title: "État", cell: ({ tx }) => <MovementState status={tx.status} /> },
              {
                title: "",
                className: "w-24 text-right",
                cell: (row) => (
                  <Link href={detail(row)} scroll={false} className={cn(BUTTON_MAUVE, SMALL)} aria-label={`Détail : ${movementName(row)}, ${row.name}`}>
                    Détail
                  </Link>
                ),
              },
            ]}
            block={(row) => (
              <Link href={detail(row)} scroll={false} className={cn("flex min-h-[66px] items-center gap-3 rounded-lg py-2", FOCUS)}>
                <span className="min-w-0 flex-1">
                  <Owner row={row} name={movementName(row)}>
                    {row.name}, {formatDate(row.tx.createdAt)}
                  </Owner>
                </span>
                <span className="flex flex-col items-end gap-0.5">
                  {amount(row)}
                  {row.tx.status !== "succeeded" && <MovementState status={row.tx.status} />}
                </span>
              </Link>
            )}
          />
          <Pager page={page} pageSize={PAGE_SIZE} total={total} href={href} />
        </>
      )}
    </>
  );
}
