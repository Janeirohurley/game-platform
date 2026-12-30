import type { Metadata } from "next";
import Link from "next/link";

import { Filters, SearchField, SelectField } from "@/components/admin/filters";
import { MatchButton } from "@/components/admin/match-button";
import { isDraw, Rating, sides } from "@/components/admin/match-view";
import {
  BUTTON_MAUVE,
  ExportLink,
  FOCUS,
  GameIcon,
  gameLabel,
  List,
  NameLines,
  NoResult,
  PageHeader,
  Pager,
  Pill,
  SMALL,
  TALL,
} from "@/components/admin/ui";
import { plural } from "@/components/profile/profile-shared";
import { agoText, formatDuration } from "@/lib/admin/format";
import { matchFilters } from "@/lib/admin/match-filters";
import { listMatches } from "@/lib/admin/queries";
import { requireAdminSession } from "@/lib/admin/session";
import { hrefWith, readParams, type RawParams } from "@/lib/admin/url-params";
import { GAMES } from "@/lib/games/registry";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Parties — Administration",
};

const PAGE_SIZE = 20;
const PATH = "/admin/matches";

/** One line per match. The realtime server writes them, nobody changes them. */
export default async function AdminMatchesPage({ searchParams }: { searchParams: RawParams }) {
  await requireAdminSession();
  const params = await readParams(searchParams);
  const filters = matchFilters(params);
  const { rows, total } = await listMatches({ ...filters, page: params.page, pageSize: PAGE_SIZE });

  const { search, game, outcome, days } = filters;
  const address = { q: search, game, outcome, days };
  const filtered = Boolean(search || game || outcome || days);
  const summary = `${plural(total, "partie")} finie${total > 1 ? "s" : ""} en ligne`;

  return (
    <>
      <PageHeader
        title="Parties"
        subtitle={`${summary}. Une ligne par partie, avec tous ses joueurs.`}
        phoneSubtitle={summary}
      >
        <Link href="/admin/matches/payantes" className={cn(BUTTON_MAUVE, TALL, "lg:mt-1")}>
          Parties payantes
        </Link>
      </PageHeader>

      <div className="relative mb-3 flex items-start lg:mb-4 lg:gap-4">
        <Filters action={PATH} className="grid flex-1 grid-cols-2 gap-2 lg:grid-cols-[minmax(0,380fr)_repeat(3,minmax(0,190fr))] lg:gap-4">
          <SearchField value={search} placeholder="Joueur ou pseudo" className="max-lg:col-span-2 max-lg:mr-[54px]" />
          <SelectField
            name="game"
            label="Jeu"
            value={game ?? ""}
            options={[{ value: "", label: "Tous les jeux" }, ...GAMES.map(({ id }) => ({ value: id, label: gameLabel(id) }))]}
          />
          <SelectField
            name="days"
            label="Période"
            value={String(days ?? "")}
            options={[
              { value: "", label: "Toutes les dates" },
              { value: "1", label: "Aujourd’hui" },
              { value: "7", label: "7 derniers jours" },
              { value: "30", label: "30 derniers jours" },
              { value: "90", label: "90 derniers jours" },
            ]}
          />
          <SelectField
            name="outcome"
            label="Résultat du joueur"
            value={outcome ?? ""}
            className="max-lg:col-span-2"
            options={[
              { value: "", label: "Tous les résultats" },
              { value: "win", label: "Gagnées" },
              { value: "loss", label: "Perdues" },
              { value: "draw", label: "Nulles" },
            ]}
          />
        </Filters>
        <span className="max-lg:absolute max-lg:top-0 max-lg:right-0">
          <ExportLink href={hrefWith(`${PATH}/export`, address)} />
        </span>
      </div>

      {rows.length === 0 ? (
        <NoResult filtered={filtered} clearHref={PATH} icon="matches" title="Aucune partie" notFound="Aucune partie trouvée">
          Les parties en ligne arrivent ici dès qu’elles sont finies.
        </NoResult>
      ) : (
        <>
          <List
            label="Parties"
            rows={rows}
            rowKey={(match) => match.roomId}
            rowClass="h-[60px]"
            columns={[
              {
                title: "Jeu",
                className: "w-[16%]",
                cell: (match) => (
                  <span className="flex items-center gap-2.5 font-bold">
                    <GameIcon game={match.gameId} className="lg:size-9" />
                    {gameLabel(match.gameId)}
                  </span>
                ),
              },
              {
                title: "Gagnant",
                className: "w-[19%] font-bold break-words",
                cell: (match) =>
                  sides(match).won ?? <Pill tone="grey">{isDraw(match) ? "Nulle" : "Sans fiche"}</Pill>,
              },
              { title: "Contre", className: "w-[25%] font-medium break-words", cell: (match) => sides(match).against },
              {
                title: "Cote",
                className: "text-right font-bold",
                // The first line is the winner's, when there is one.
                cell: (match) => <Rating change={match.players[0].ratingChange} />,
              },
              { title: "Durée", className: "text-right font-semibold tabular-nums", cell: (match) => formatDuration(match.seconds) },
              { title: "Quand", className: "text-right text-[#6b6380]", cell: (match) => agoText(match.playedAt) },
              {
                title: "",
                className: "w-24 text-right",
                cell: (match) => (
                  <MatchButton match={match} label={`Voir la partie de ${gameLabel(match.gameId)}`} className={cn(BUTTON_MAUVE, SMALL)}>
                    Voir
                  </MatchButton>
                ),
              },
            ]}
            block={(match) => {
              const { won, against } = sides(match);
              const draw = isDraw(match);
              return (
                <MatchButton
                  match={match}
                  className={cn("flex min-h-[66px] w-full cursor-pointer items-center gap-3 rounded-lg py-2 text-left", FOCUS)}
                >
                  <GameIcon game={match.gameId} />
                  <NameLines name={won ? `${won} gagne${won.includes(", ") ? "nt" : ""}` : draw ? "Partie nulle" : `${against} perd`}>
                    {won ? `contre ${against}` : draw ? against : "contre un joueur sans fiche"}
                  </NameLines>
                  <span className="self-end pb-1.5 text-right text-[13.5px] leading-[18px] text-[#6b6380]">
                    {formatDuration(match.seconds)}
                    <span className="block">{agoText(match.playedAt)}</span>
                  </span>
                </MatchButton>
              );
            }}
          />
          <Pager page={params.page} pageSize={PAGE_SIZE} total={total} href={(page) => hrefWith(PATH, { ...address, page })} />
        </>
      )}
    </>
  );
}
