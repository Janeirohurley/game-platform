import type { Metadata } from "next";
import Link from "next/link";

import { Filters, SearchField } from "@/components/admin/filters";
import {
  BUTTON_MAUVE,
  Chips,
  count,
  ExportLink,
  FOCUS,
  List,
  NoResult,
  PageHeader,
  Pager,
  Pill,
  SMALL,
  Who,
} from "@/components/admin/ui";
import { plural } from "@/components/profile/profile-shared";
import { agoText, levelProgress } from "@/lib/admin/format";
import { listGamers, type AdminGamerRow } from "@/lib/admin/queries";
import { requireAdminSession } from "@/lib/admin/session";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Joueurs — Administration",
};

const PAGE_SIZE = 20;
const PATH = "/admin/gamers";
const sheet = (gamer: AdminGamerRow) => `${PATH}/${encodeURIComponent(gamer.username)}`;

export default async function AdminGamersPage({ searchParams }: { searchParams: RawParams }) {
  await requireAdminSession();
  const { page, text } = await readParams(searchParams);
  const search = text("q");
  const robots = text("filter") === "robots";

  const { rows, counts, total } = await listGamers({ page, pageSize: PAGE_SIZE, search, robots });

  const who = (gamer: AdminGamerRow, details: string) => (
    <Who image={gamer.image} robot={gamer.isBot} name={`@${gamer.username}`}>
      {details}
    </Who>
  );
  const filters = { q: search, filter: robots ? "robots" : "" };

  return (
    <>
      <PageHeader
        title="Joueurs"
        subtitle={robots ? `${plural(counts.robots, "robot")}.` : `${plural(counts.players, "joueur")}, le dernier qui a joué en premier.`}
        phoneSubtitle={robots ? plural(counts.robots, "robot") : `${plural(counts.players, "joueur")}, sans les robots`}
      />

      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2.5 lg:mb-4">
        <Filters action={PATH} keep={{ filter: filters.filter }} className="flex-1 lg:max-w-[360px]">
          <SearchField value={search} placeholder="Pseudo, nom ou adresse mail" />
        </Filters>
        <div className="min-w-0 max-lg:order-last max-lg:w-full lg:flex-1">
          <Chips
            label="Joueurs ou robots"
            chips={[
              { label: "Joueurs", href: hrefWith(PATH, { q: search }), count: counts.players, open: !robots },
              { label: "Robots", href: hrefWith(PATH, { q: search, filter: "robots" }), count: counts.robots, open: robots },
            ]}
          />
        </div>
        <ExportLink href={hrefWith(`${PATH}/export`, filters)} />
      </div>

      {rows.length === 0 ? (
        <NoResult
          filtered={search !== "" || robots}
          clearHref={PATH}
          icon="player"
          title="Aucun joueur"
          notFound={search ? "Personne ne porte ce nom" : "Aucun robot"}
          advice={search ? "Essaie le pseudo ou l’adresse mail." : "Crée-les dans Robots."}
        >
          Ils arrivent ici dès leur première connexion.
        </NoResult>
      ) : (
        <>
          <List
            label="Joueurs"
            rows={rows}
            rowKey={(gamer) => gamer.userId}
            columns={[
              {
                title: "Joueur",
                className: "w-[27%]",
                cell: (gamer) => who(gamer, gamer.lastPlayedAt ? agoText(gamer.lastPlayedAt) : "jamais joué"),
              },
              {
                title: "Niveau",
                className: "w-[13%]",
                cell: (gamer) => {
                  const { done, needed } = levelProgress(gamer.level, gamer.xp);
                  return (
                    <span className="block text-[14.5px] leading-5 font-bold" title={`${done} XP sur ${needed}`}>
                      Niveau {gamer.level}
                      <span aria-hidden className="mt-0.5 block h-2 w-24 overflow-hidden rounded-full bg-[#e6e0f2]">
                        <span className="block h-full rounded-full bg-[#5b3fd0]" style={{ width: `${(done / needed) * 100}%` }} />
                      </span>
                    </span>
                  );
                },
              },
              { title: "Cote", className: "font-bold tabular-nums", cell: (gamer) => count(gamer.rating) },
              { title: "Parties", className: "font-semibold tabular-nums", cell: (gamer) => count(gamer.gamesPlayed) },
              {
                title: "Gagnées, perdues, nulles",
                className: "font-semibold tabular-nums",
                cell: (gamer) => (
                  <span className="flex gap-2.5">
                    <span className="text-[#0a7540]">{count(gamer.wins)} G</span>
                    <span className="text-[#a92318]">{count(gamer.losses)} P</span>
                    <span className="text-[#6b6380]">{count(gamer.draws)} N</span>
                  </span>
                ),
              },
              {
                title: "Profil",
                cell: (gamer) => <Pill tone={gamer.isPublic ? "green" : "grey"}>{gamer.isPublic ? "Public" : "Privé"}</Pill>,
              },
              {
                title: "",
                className: "w-32 text-right",
                cell: (gamer) => (
                  <Link href={sheet(gamer)} className={cn(BUTTON_MAUVE, SMALL)} aria-label={`Voir la fiche de ${gamer.username}`}>
                    Voir la fiche
                  </Link>
                ),
              },
            ]}
            block={(gamer) => (
              <Link href={sheet(gamer)} className={cn("flex min-h-[66px] items-center gap-3 rounded-lg py-2", FOCUS)}>
                <span className="min-w-0 flex-1">
                  {who(gamer, `Niveau ${gamer.level}, ${plural(gamer.gamesPlayed, "partie")}, ${count(gamer.wins)} gagnée${gamer.wins > 1 ? "s" : ""}`)}
                </span>
                <span className="text-right">
                  <span className="block text-base leading-5 font-bold tabular-nums">{count(gamer.rating)}</span>
                  <span className="block text-[13px] leading-[18px] text-[#6b6380]">cote</span>
                </span>
              </Link>
            )}
          />
          <Pager page={page} pageSize={PAGE_SIZE} total={total} href={(to) => hrefWith(PATH, { ...filters, page: to })} />
        </>
      )}
    </>
  );
}
