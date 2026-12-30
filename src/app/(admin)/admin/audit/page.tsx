import type { Metadata } from "next";
import Link from "next/link";

import { Filters, SearchField, SelectField } from "@/components/admin/filters";
import { AdminIcon } from "@/components/admin/icons";
import { BUTTON_MAUVE, Dot, List, NameLines, NoResult, PageHeader, Pager, Pill, SMALL } from "@/components/admin/ui";
import { targetOf } from "@/lib/admin/audit";
import { agoText, formatDate } from "@/lib/admin/format";
import { ACTIONS, journalLine } from "@/lib/admin/journal";
import { listAuditActors, listAuditLog } from "@/lib/admin/queries";
import { requireAdminSession } from "@/lib/admin/session";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Journal — Administration",
};

const PAGE_SIZE = 20;
const PATH = "/admin/audit";
const DAY = 86_400_000;

/** Every attempt of an administrator, done or refused. This page only reads. */
export default async function AdminAuditPage({ searchParams }: { searchParams: RawParams }) {
  await requireAdminSession();
  const { page, text, oneOf } = await readParams(searchParams);
  const search = text("q");
  const action = oneOf("action", Object.keys(ACTIONS));
  const target = text("target");
  const actors = await listAuditActors();
  const actor = oneOf("actor", actors.map(({ id }) => id));

  const list = await listAuditLog({
    page,
    pageSize: PAGE_SIZE,
    search,
    action,
    actorId: actor,
    targetUserId: target || undefined,
  });
  const rows = list.rows.map((row) => ({ ...row, ...journalLine(row) }));
  type Row = (typeof rows)[number];
  const filters = { q: search, action, actor, target };
  // A deleted account keeps its name in the lines of the journal.
  const targetName = target && (rows[0]?.targetTag ?? rows[0]?.targetGamerTag ?? (await targetOf(target)).name);

  const when = (row: Row) =>
    // eslint-disable-next-line react-hooks/purity -- a server page, read again at each visit
    Date.now() - row.createdAt.getTime() < DAY ? agoText(row.createdAt) : formatDate(row.createdAt);
  const result = (row: Row) => <Pill tone={row.failed ? "red" : "green"}>{row.failed ? "Échec" : "Réussi"}</Pill>;

  return (
    <>
      <PageHeader
        title="Journal"
        subtitle="Tout ce que font les admins, réussi ou non. Rien ne peut y être effacé."
        phoneSubtitle="Tout ce que font les admins"
      />

      <Filters
        action={PATH}
        keep={{ target }}
        className="mb-3 grid grid-cols-2 gap-2 lg:mb-4 lg:max-w-[832px] lg:grid-cols-[minmax(0,380fr)_minmax(0,220fr)_minmax(0,200fr)] lg:gap-4"
      >
        <SearchField value={search} placeholder="Joueur ou adresse mail" className="max-lg:col-span-2" />
        <SelectField
          name="action"
          label="Action"
          value={action ?? ""}
          options={[
            { value: "", label: "Toutes les actions" },
            ...Object.entries(ACTIONS).map(([value, { label }]) => ({ value, label })),
          ]}
        />
        <SelectField
          name="actor"
          label="Admin"
          value={actor ?? ""}
          options={[{ value: "", label: "Tous les admins" }, ...actors.map(({ id, name }) => ({ value: id, label: name }))]}
        />
      </Filters>

      {target && (
        <p className="mb-3 flex flex-wrap items-center gap-2.5 text-[15px] font-semibold">
          Seulement ce qui touche {targetName}
          <Link href={hrefWith(PATH, { ...filters, target: "" })} className={cn(BUTTON_MAUVE, SMALL)}>
            <AdminIcon name="close" className="size-4" />
            Voir tout
          </Link>
        </p>
      )}

      {rows.length === 0 ? (
        <NoResult
          filtered={Boolean(search || action || actor || target)}
          clearHref={PATH}
          icon="journal"
          title="Le journal est vide"
          notFound="Rien dans le journal"
        >
          Chaque action d’un admin s’écrit ici, toute seule.
        </NoResult>
      ) : (
        <>
          <List
            label="Journal"
            rows={rows}
            rowKey={(row) => row.id}
            columns={[
              {
                title: "Qui a fait quoi",
                className: "w-[43%]",
                cell: (row) => (
                  <span className="flex items-center gap-3">
                    <Dot icon={row.icon} color={row.color} className="lg:size-9" />
                    <NameLines name={row.sentence} />
                  </span>
                ),
              },
              { title: "Détail", className: "w-[30%] font-medium break-words", cell: (row) => row.detail },
              { title: "Quand", className: "text-[#6b6380]", cell: when },
              { title: "Résultat", className: "text-right", cell: result },
            ]}
            block={(row) => (
              <span className="flex items-center gap-3 py-3">
                <Dot icon={row.icon} color={row.color} className="size-9" />
                <span className="min-w-0 flex-1">
                  <NameLines name={row.sentence}>{row.detail}</NameLines>
                  <span className="mt-0.5 flex min-h-[18px] items-center justify-between gap-2 text-[13.5px] text-[#6b6380]">
                    {when(row)}
                    {row.failed && result(row)}
                  </span>
                </span>
              </span>
            )}
          />
          <Pager page={page} pageSize={PAGE_SIZE} total={list.total} href={(to) => hrefWith(PATH, { ...filters, page: to })} />
        </>
      )}
    </>
  );
}
