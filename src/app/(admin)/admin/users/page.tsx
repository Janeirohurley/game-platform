import type { Metadata } from "next";
import Link from "next/link";

import { Filters, SearchField } from "@/components/admin/filters";
import { LeavingList } from "@/components/admin/leaving-list";
import {
  BUTTON_MAUVE,
  Chips,
  ExportLink,
  List,
  NoResult,
  PageHeader,
  Pager,
  Pill,
  SMALL,
  Who,
} from "@/components/admin/ui";
import { UserRowActions, type Account } from "@/components/admin/user-row-actions";
import { plural } from "@/components/profile/profile-shared";
import { LEGAL } from "@/lib/legal";
import { agoText, formatDay, isBanned } from "@/lib/admin/format";
import { listUsers, USER_FILTERS, type AdminUserRow, type UserFilter } from "@/lib/admin/queries";
import { requireAdminSession } from "@/lib/admin/session";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Utilisateurs — Administration",
};

const PAGE_SIZE = 20;
const PATH = "/admin/users";

const LABELS: Record<UserFilter, string> = {
  all: "Tous",
  players: "Joueurs",
  robots: "Robots",
  admins: "Admins",
  banned: "Désactivés",
  leaving: "À supprimer",
};

const WAITING = `Chaque compte attend ${LEGAL.deletionDays} jours. Si le joueur se reconnecte, il est gardé.`;

const nameOf = (user: AdminUserRow) => user.gamerTag ?? user.name;

function Role({ user }: { user: AdminUserRow }) {
  if (user.isBot) return <Pill tone="mauve">Robot</Pill>;
  return user.role === "admin" ? <Pill tone="dark">Admin</Pill> : <Pill tone="grey">Joueur</Pill>;
}

function State({ user }: { user: AdminUserRow }) {
  if (user.deletionRequestedAt) return <Pill tone="yellow">À supprimer</Pill>;
  if (isBanned(user)) {
    return (
      <span title={user.banReason ?? undefined}>
        <Pill tone="red">Désactivé</Pill>
        <span className="mt-0.5 block text-[12.5px] leading-4 text-[#6b6380]">
          {user.banExpires ? `jusqu’au ${formatDay(user.banExpires)}` : "pour toujours"}
        </span>
      </span>
    );
  }
  return user.emailVerified ? <Pill tone="green">Actif</Pill> : <Pill tone="yellow">Pas confirmé</Pill>;
}

export default async function AdminUsersPage({ searchParams }: { searchParams: RawParams }) {
  const session = await requireAdminSession();
  const { page, text, oneOf } = await readParams(searchParams);
  const search = text("q");
  const filter = oneOf("filter", USER_FILTERS) ?? "all";

  const leaving = filter === "leaving";
  const { rows, counts, total } = await listUsers({ page, pageSize: PAGE_SIZE, search, filter });

  const account = (user: AdminUserRow): Account => ({
    id: user.id,
    name: nameOf(user),
    gamerTag: user.gamerTag,
    isBot: user.isBot,
    isAdmin: user.role === "admin",
    isMe: user.id === session.user.id,
    banned: isBanned(user),
    leaving: user.deletionRequestedAt !== null,
    balanceMinor: user.balanceMinor,
  });
  const who = (user: AdminUserRow) => (
    <Who image={user.image} robot={user.isBot} name={nameOf(user)}>
      {user.isBot ? "Pas d’adresse" : user.email}
    </Who>
  );
  const filters = { q: search, filter: filter === "all" ? "" : filter };

  return (
    <>
      <PageHeader
        title={leaving ? "Comptes à supprimer" : "Utilisateurs"}
        subtitle={leaving ? WAITING : `${plural(counts.players, "joueur")} et ${plural(counts.robots, "robot")}${search ? " trouvés" : ""}.`}
        phoneSubtitle={leaving ? WAITING : `${plural(counts.players, "joueur")} et ${plural(counts.robots, "robot")}`}
      />

      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2.5 lg:mb-4">
        <Filters action={PATH} keep={{ filter: filters.filter }} className="flex-1 lg:max-w-[360px] xl:max-w-[240px]">
          <SearchField value={search} placeholder="Nom ou adresse mail" />
        </Filters>
        <div className="min-w-0 max-xl:order-last max-xl:w-full xl:flex-1">
          <Chips
            label="Comptes"
            chips={USER_FILTERS.map((value) => ({
              label: LABELS[value],
              href: hrefWith(PATH, { q: search, filter: value === "all" ? "" : value }),
              count: counts[value],
              open: value === filter,
            }))}
          />
        </div>
        <span className="lg:ml-auto">
          <ExportLink href={hrefWith(`${PATH}/export`, filters)} />
        </span>
      </div>

      {rows.length === 0 ? (
        <NoResult
          filtered={search !== "" || filter !== "all"}
          clearHref={PATH}
          icon="users"
          title="Aucun compte"
          notFound={search ? "Personne ne porte ce nom" : "Personne ici"}
          advice={search ? "Essaie le pseudo ou l’adresse mail." : "Aucun compte ne correspond à ce filtre."}
        >
          Les comptes arrivent ici dès leur inscription.
        </NoResult>
      ) : (
        <>
          {leaving ? (
            <LeavingList rows={rows} who={who} account={account} />
          ) : (
            <List
              label="Comptes"
              rows={rows}
              rowKey={(user) => user.id}
              columns={[
                { title: "Compte", className: "w-[30%]", cell: who },
                { title: "Rôle", cell: (user) => <Role user={user} /> },
                {
                  title: "Dernière partie",
                  className: "text-[#6b6380]",
                  cell: (user) => (user.lastPlayedAt ? agoText(user.lastPlayedAt) : "jamais"),
                },
                { title: "Inscrit le", className: "text-[#6b6380]", cell: (user) => formatDay(user.createdAt) },
                { title: "État", cell: (user) => <State user={user} /> },
                {
                  title: "",
                  className: "w-32",
                  cell: (user) => (
                    <span className="flex justify-end gap-2">
                      {user.gamerTag && (
                        <Link href={`/admin/gamers/${encodeURIComponent(user.gamerTag)}`} className={cn(BUTTON_MAUVE, SMALL)}>
                          Fiche
                        </Link>
                      )}
                      <UserRowActions account={account(user)} />
                    </span>
                  ),
                },
              ]}
              block={(user) => (
                <UserRowActions account={account(user)}>
                  <span className="min-w-0 flex-1">{who(user)}</span>
                  {user.deletionRequestedAt || isBanned(user) || (!user.emailVerified && !user.isBot) ? <State user={user} /> : <Role user={user} />}
                </UserRowActions>
              )}
            />
          )}
          <Pager page={page} pageSize={PAGE_SIZE} total={total} href={(to) => hrefWith(PATH, { ...filters, page: to })} />
          <p className="mt-4 text-center text-sm text-[#6b6380] lg:hidden">Appuie sur un compte pour agir</p>
        </>
      )}
    </>
  );
}
