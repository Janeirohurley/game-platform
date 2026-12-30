import type { Metadata } from "next";
import Link from "next/link";

import { BUTTON_MAUVE, count, FOCUS, GameIcon, List, NameLines, PageHeader, Pill, SMALL } from "@/components/admin/ui";
import { agoText, formatDuration } from "@/lib/admin/format";
import { getGamesOverview, type AdminGameRow } from "@/lib/admin/queries";
import { requireAdminSession } from "@/lib/admin/session";
import { gameName, isGamePlayableOnline, playersLabel } from "@/lib/games/registry";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Jeux — Administration",
};

function State({ game }: { game: AdminGameRow["game"] }) {
  if (game.status !== "live") return <Pill tone="grey">Bientôt</Pill>;
  return isGamePlayableOnline(game.slug) ? <Pill tone="green">En ligne</Pill> : <Pill tone="yellow">Hors ligne</Pill>;
}

/** The games of the catalogue; one nobody played shows zeros. */
export default async function AdminGamesPage() {
  await requireAdminSession();
  const rows = await getGamesOverview();
  const online = rows.filter(({ game }) => isGamePlayableOnline(game.slug)).length;
  const summary = `${rows.length} jeux, ${online === rows.length ? "tous jouables" : `${online} jouable${online > 1 ? "s" : ""}`} en ligne`;

  const who = ({ game }: AdminGameRow) => (
    <span className="flex min-w-0 items-center gap-3">
      <GameIcon game={game.id} />
      <NameLines name={gameName(game)}>{playersLabel(game)}</NameLines>
    </span>
  );
  const fact = (label: string, value: string) => (
    <span className="flex justify-between gap-4 pl-[50px] text-[14.5px] leading-[23px]">
      <span className="text-[#6b6380]">{label}</span>
      <strong className="tabular-nums">{value}</strong>
    </span>
  );

  return (
    <>
      <PageHeader title="Jeux" subtitle={`${summary}.`} phoneSubtitle={summary} />
      <List
        label="Jeux"
        rows={rows}
        rowKey={({ game }) => game.id}
        rowClass="h-[68px]"
        columns={[
          { title: "Jeu", className: "w-[20%]", cell: who },
          { title: "État", cell: ({ game }) => <State game={game} /> },
          { title: "Parties", className: "text-right font-semibold tabular-nums", cell: (row) => count(row.matches) },
          { title: "Joueurs", className: "text-right font-semibold tabular-nums", cell: (row) => count(row.players) },
          {
            title: "Cote moyenne",
            className: "text-right font-semibold tabular-nums",
            cell: (row) => (row.avgRating === null ? "—" : count(Math.round(row.avgRating))),
          },
          { title: "Temps joué", className: "text-right font-semibold tabular-nums", cell: (row) => formatDuration(row.seconds) },
          {
            title: "Dernière partie",
            className: "text-right text-[#6b6380]",
            cell: (row) => (row.lastPlayedAt ? agoText(row.lastPlayedAt) : "jamais"),
          },
          {
            title: "",
            className: "w-32 text-right",
            cell: ({ game }) => (
              <Link href={`/games/${game.slug}`} className={cn(BUTTON_MAUVE, SMALL)} aria-label={`Voir la page de ${gameName(game)}`}>
                Voir la page
              </Link>
            ),
          },
        ]}
        block={(row) => (
          <Link href={`/games/${row.game.slug}`} className={cn("block rounded-lg py-3.5", FOCUS)}>
            <span className="mb-1.5 flex items-center justify-between gap-3">
              {who(row)}
              <State game={row.game} />
            </span>
            {fact("Parties", count(row.matches))}
            {fact("Joueurs", count(row.players))}
            {row.avgRating !== null && fact("Cote moyenne", count(Math.round(row.avgRating)))}
            {row.seconds > 0 && fact("Temps joué", formatDuration(row.seconds))}
            {row.lastPlayedAt && fact("Dernière partie", agoText(row.lastPlayedAt))}
          </Link>
        )}
      />
      <p className="mt-4 rounded-[14px] bg-[#f1edfb] px-5 py-3.5 text-[14.5px] leading-5 font-semibold lg:text-[15px]">
        Une partie compte une seule fois, même quand six joueurs y participent.
      </p>
    </>
  );
}
