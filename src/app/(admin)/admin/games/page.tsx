import type { Metadata } from "next";
import Link from "next/link";

import { RuleSwitch } from "@/components/admin/rule-switches";
import { BLOCK, BUTTON_MAUVE, count, FOCUS, GameIcon, List, NameLines, PageHeader, Pill, SMALL, TITLE } from "@/components/admin/ui";
import { agoText, formatDuration } from "@/lib/admin/format";
import { getGamesOverview, type AdminGameRow } from "@/lib/admin/queries";
import { requireAdminSession } from "@/lib/admin/session";
import { getClosedRules } from "@/lib/site-rules";
import { TALK, TALK_NAMES } from "@/lib/realtime/talk";
import { gameName, isGamePlayableOnline, playersLabel } from "@/lib/games/registry";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Jeux — Administration",
};

function State({ game, closed }: { game: AdminGameRow["game"]; closed: boolean }) {
  if (closed) return <Pill tone="red">Caché</Pill>;
  if (game.status !== "live") return <Pill tone="grey">Bientôt</Pill>;
  return isGamePlayableOnline(game.slug) ? <Pill tone="green">En ligne</Pill> : <Pill tone="yellow">Hors ligne</Pill>;
}

const GRID = "grid grid-cols-4 items-center lg:grid-cols-[minmax(0,1fr)_repeat(4,112px)]";

/** Who sees each game, and what people can say there. */
function Switches({ rows, closed }: { rows: AdminGameRow[]; closed: string[] }) {
  const columns = ["Visible", ...TALK.map((name) => TALK_NAMES[name].title)];
  const cell = (key: string, title: string, control: React.ReactNode) => (
    <span key={key} className="flex flex-col items-center text-[13px] leading-4 text-[#6b6380]">
      {control}
      <span aria-hidden className="lg:hidden">{title}</span>
    </span>
  );
  const talk = (id: string, name: string) =>
    TALK.map((what) => {
      const rule = id ? `${what}:${id}` : what;
      const { title } = TALK_NAMES[what];
      return cell(
        what,
        title,
        <RuleSwitch rule={rule} label={`${title}, ${name}`} open={!closed.includes(rule)} held={Boolean(id) && closed.includes(what)} />,
      );
    });
  return (
    <section className={cn(BLOCK, "mb-4 px-4 py-3.5 lg:px-6 lg:py-5")}>
      <h2 className={TITLE}>Ouvrir et fermer</h2>
      <p className="mt-1 text-[15px] leading-5 text-[#6b6380]">
        Un jeu caché disparaît du site. Une partie déjà commencée va jusqu’au bout, et les résultats restent.
      </p>
      <div aria-hidden className={cn(GRID, "mt-3 text-center text-[15px] font-bold max-lg:hidden")}>
        <span />
        {columns.map((title) => <span key={title}>{title}</span>)}
      </div>
      <ul className="divide-y-[1.2px] divide-[#efeaf7]">
        <li className={cn(GRID, "gap-y-1 py-2.5")}>
          <strong className="col-span-4 lg:col-span-1">Tous les jeux</strong>
          <span className="max-lg:hidden" />
          {talk("", "tous les jeux")}
        </li>
        {rows.map(({ game }) => (
          <li key={game.id} className={cn(GRID, "gap-y-1 py-2.5")}>
            <span className="col-span-4 flex items-center gap-3 font-bold lg:col-span-1">
              <GameIcon game={game.id} />
              {gameName(game)}
            </span>
            {cell("game", "Visible", <RuleSwitch rule={`game:${game.id}`} label={`${gameName(game)} visible`} open={!closed.includes(`game:${game.id}`)} />)}
            {talk(game.id, gameName(game))}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The games of the catalogue; one nobody played shows zeros. */
export default async function AdminGamesPage() {
  await requireAdminSession();
  const [rows, closed] = await Promise.all([getGamesOverview(), getClosedRules()]);
  const hidden = (id: string) => closed.includes(`game:${id}`);
  const online = rows.filter(({ game }) => isGamePlayableOnline(game.slug) && !hidden(game.id)).length;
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
      <Switches rows={rows} closed={closed} />
      <List
        label="Jeux"
        rows={rows}
        rowKey={({ game }) => game.id}
        rowClass="h-[68px]"
        columns={[
          { title: "Jeu", className: "w-[20%]", cell: who },
          { title: "État", cell: ({ game }) => <State game={game} closed={hidden(game.id)} /> },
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
              <State game={row.game} closed={hidden(row.game.id)} />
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
