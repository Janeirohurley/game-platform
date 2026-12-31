import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";

import { ActivityChart } from "@/components/admin/activity-chart";
import { Filters, SelectField } from "@/components/admin/filters";
import type { AdminIconName } from "@/components/admin/icons";
import { AdminIcon } from "@/components/admin/icons";
import { answers, seats, ServerDot, tableState } from "@/components/admin/live";
import {
  BLOCK,
  BUTTON_MAUVE,
  BUTTON_YELLOW,
  count,
  Counter,
  Dot,
  EmptyBlock,
  GameIcon,
  gameLabel,
  LINK,
  NameLines,
  PageHeader,
  Pill,
  points,
  TALL,
  TITLE,
} from "@/components/admin/ui";
import { plural } from "@/components/profile/profile-shared";
import {
  agoText,
  beforeText,
  compareText,
  formatDuration,
  greeting,
  matchTitle,
  type Period,
} from "@/lib/admin/format";
import { getLiveKitOperationalStatus } from "@/lib/admin/livekit-status";
import { getPointsOverview } from "@/lib/admin/points-queries";
import { getActivity, listMatches } from "@/lib/admin/queries";
import { listActiveRealtimeRooms } from "@/lib/admin/realtime-rooms";
import { requireAdminSession } from "@/lib/admin/session";
import { getBudgetState, isBudgetLow } from "@/lib/admin/site-account";
import { readParams, type RawParams } from "@/lib/admin/url-params";
import { readBackup } from "@/lib/backup/client";
import { getReferralSettings, isComplete } from "@/lib/referral/settings";
import { getWalletSettings } from "@/lib/wallet/settings";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Administration",
};

function Todo({
  icon,
  color,
  title,
  text,
  action,
  href,
  main,
}: {
  icon: AdminIconName;
  color: string;
  title: string;
  text: string;
  action: string;
  href: string;
  main?: boolean;
}) {
  return (
    <section className={cn(BLOCK, "px-3.5 pt-3.5 pb-[13px] lg:px-[18px] lg:pt-[18px]")}>
      <div className="flex items-center gap-3 lg:gap-3.5">
        <Dot icon={icon} color={color} />
        <div className="min-w-0">
          <h2 className="text-[16.5px] leading-[22px] font-bold lg:text-[17px]">{title}</h2>
          <p className="text-[13.5px] leading-5 text-[#6b6380] lg:text-sm">{text}</p>
        </div>
      </div>
      <Link
        href={href}
        className={cn(main ? BUTTON_YELLOW : BUTTON_MAUVE, "mt-3.5 h-11 w-full text-[15px] lg:mt-[26px] lg:h-10")}
      >
        {action}
      </Link>
    </section>
  );
}

/** Read apart: a server which does not answer must not hold the page. */
async function Live() {
  const [game, voice] = await Promise.all([listActiveRealtimeRooms(), getLiveKitOperationalStatus()]);
  const tables = game.ok ? game.rooms : [];
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className={TITLE}>En direct</h2>
        {game.ok && <Pill tone={tables.length ? "green" : "grey"}>{plural(tables.length, "table")}</Pill>}
      </div>
      <ul className="mt-3 grid flex-1 content-start gap-3.5 lg:mt-4">
        {tables.slice(0, 2).map((room) => (
          <li key={room.roomId} className="flex items-center gap-3">
            <GameIcon game={room.gameId} className="lg:size-[42px]" />
            <NameLines name={`${gameLabel(room.gameId)}, ${seats(room)}`}>
              {tableState(room).label}
              {room.createdAt && `, ouverte ${agoText(new Date(room.createdAt))}`}
            </NameLines>
          </li>
        ))}
        {tables.length === 0 && (
          <li className="text-[15px] leading-[22px] text-[#6b6380]">
            {game.ok
              ? "Aucune table ouverte. Elles arrivent ici dès leur création."
              : "Les parties en ligne sont coupées. Relance le serveur de jeu, puis actualise."}
          </li>
        )}
      </ul>
      <ul className="mt-3.5 grid gap-2 border-t-[1.2px] border-[#efeaf7] pt-3.5 text-[15px] font-semibold">
        <li className="flex items-center gap-2.5">
          <ServerDot ok={game.ok} />
          Serveur de jeu : {answers(game.ok)}
        </li>
        <li className="flex items-center gap-2.5">
          <ServerDot ok={voice.ok} />
          Voix : {answers(voice.ok)}
        </li>
      </ul>
    </>
  );
}

const PERIODS = { "7": 7, "30": 30, "90": 90 } as const;

/**
 * The /admin dashboard: what waits for an action, then the activity. Every
 * number is read from the database, nothing is invented.
 */
export default async function AdminDashboardPage({ searchParams }: { searchParams: RawParams }) {
  // Guard FIRST: a redirect emitted here carries no payload, so the
  // metrics below can never leak into an unauthorized response.
  const session = await requireAdminSession();
  const params = await readParams(searchParams);
  const days: Period = PERIODS[params.oneOf("days", ["7", "30", "90"]) ?? "7"];

  /*
   * These run SEQUENTIALLY on purpose. Firing them all at once via
   * Promise.all deadlocks in the Next dev runtime (postgres.js pool ×
   * transaction pooler :6543): the RSC stream never closes and the UI
   * spins forever. The section-level loading.tsx streams meanwhile.
   */
  const settings = await getWalletSettings();
  const activity = await getActivity(days);
  const money = await getPointsOverview(settings);
  const recent = await listMatches({ page: 1, pageSize: 3, search: "" });

  const { handle } = money.withdrawals;
  const noPrice = settings.buyMinorPerPoint === null;
  const noReferral = !isComplete(await getReferralSettings());
  const budget = await getBudgetState();
  const lowBudget = isBudgetLow(budget);
  const backup = await readBackup(2000);
  const noBackup = !backup
    ? "Le programme de sauvegarde ne répond pas"
    : backup.error
      ? "La dernière copie n’a pas marché"
      : backup.places.some(({ ok }) => ok === false)
        ? "Un endroit ne reçoit plus les copies"
        : backup.downloadDue
          ? "C’est l’heure de télécharger une copie"
          : !backup.settings.rhythm.on && !backup.settings.reminder.on
            ? "Aucune copie de la base ne se fait seule"
            : null;

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${session.user.name}`}
        subtitle="Ce qui t’attend d’abord, puis l’activité du site."
        phoneSubtitle="Ce qui t’attend d’abord"
      >
        <Link href="/admin/wallets" className={cn(BUTTON_YELLOW, TALL, "mt-1 min-w-[226px] max-lg:hidden")}>
          Ajouter des points
        </Link>
      </PageHeader>

      {handle.count === 0 && !noPrice && !noReferral && !lowBudget && !noBackup ? (
        <EmptyBlock icon="done" color="#12a35a" title="Rien ne t’attend">
          Aucun retrait à traiter, le budget, les prix, le parrainage et les sauvegardes sont bons.
        </EmptyBlock>
      ) : (
        <div className="grid gap-2.5 md:grid-cols-[repeat(auto-fit,minmax(300px,1fr))] lg:gap-4">
          {handle.count > 0 && (
            <Todo
              main
              icon="withdrawals"
              color="#e23a2b"
              title={`${plural(handle.count, "retrait")} à traiter`}
              text={`${points(handle.points)}, soit ${handle.money}`}
              action="Voir les retraits"
              href="/admin/withdrawals"
            />
          )}
          {lowBudget && (
            <Todo
              icon="siteAccount"
              color="#e23a2b"
              title={budget.site === 0 ? "Le budget est vide" : "Budget bas"}
              text={`Il reste ${points(budget.site)} à vendre ou à donner`}
              action="Voir le budget"
              href="/admin/caisse"
            />
          )}
          {noBackup && (
            <Todo icon="download" color="#e23a2b" title="Sauvegardes" text={noBackup} action="Voir les sauvegardes" href="/admin/sauvegardes" />
          )}
          {noPrice && (
            <Todo
              icon="rates"
              color="#c98a05"
              title="Prix d’achat pas fixé"
              text="Personne ne sait ce que coûte un point"
              action="Fixer le prix"
              href="/admin/settings"
            />
          )}
          {noReferral && (
            <Todo
              icon="users"
              color="#5b3fd0"
              title="Parrainage pas réglé"
              text="Aucun cadeau n’est payé pour le moment"
              action="Choisir les gains"
              href="/admin/settings?onglet=parrainage"
            />
          )}
        </div>
      )}

      <Link href="/admin/wallets" className={cn(BUTTON_MAUVE, "relative mt-2.5 h-11 w-full text-[15.5px] lg:hidden")}>
        <AdminIcon name="add" className="absolute left-3" />
        Ajouter des points à un joueur
      </Link>

      <div className="mt-3.5 grid grid-cols-2 gap-2 lg:mt-4 lg:grid-cols-4 lg:gap-4">
        <Counter label="Joueurs" value={count(activity.players)}>
          {activity.newPlayers === 0
            ? "aucun nouveau"
            : plural(activity.newPlayers, "nouveau").replace("nouveaus", "nouveaux")}
          , {plural(activity.robots, "robot")}
          <span className="max-lg:hidden"> à part</span>
        </Counter>
        <Counter label="Parties" value={count(activity.matches)}>
          {compareText(activity.matches, activity.matchesBefore, days)}
        </Counter>
        <Counter label="Joueurs actifs" value={count(activity.activePlayers)}>
          ont joué en {days} jours
        </Counter>
        <Counter label="Points chez les joueurs" value={count(money.points)}>
          à payer en retrait : {count(handle.points)}
        </Counter>
      </div>

      <div className="mt-3.5 grid gap-3.5 lg:mt-4 lg:gap-4 xl:grid-cols-[minmax(0,1fr)_392px]">
        <section className={cn(BLOCK, "min-w-0 px-3.5 pt-3 pb-4 lg:pt-[18px] lg:pr-[18px] lg:pb-[19px] lg:pl-[22px]")}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className={TITLE}>Parties par jour</h2>
              <p className="text-[13.5px] leading-5 text-[#6b6380] lg:text-[14.5px]">
                {plural(activity.matches, "partie")}
                {activity.matchesBefore > 0
                  ? `, contre ${count(activity.matchesBefore)} ${beforeText(days)}`
                  : `, et aucune ${beforeText(days)}`}
              </p>
            </div>
            <Filters action="/admin">
              <SelectField
                name="days"
                label="Période"
                value={String(days)}
                options={Object.keys(PERIODS).map((value) => ({ value, label: `${value} jours` }))}
                className="w-[132px] lg:w-[170px]"
              />
            </Filters>
          </div>
          <ActivityChart days={activity.days} />
        </section>

        <section className={cn(BLOCK, "flex min-w-0 flex-col px-3.5 pt-3.5 pb-4 lg:px-[22px] lg:pt-[18px]")}>
          <Suspense
            fallback={
              <>
                <h2 className={TITLE}>En direct</h2>
                <p className="mt-3 flex-1 text-[15px] text-[#6b6380]">On demande aux serveurs…</p>
              </>
            }
          >
            <Live />
          </Suspense>
          <Link href="/admin/rooms" className={cn(BUTTON_MAUVE, "mt-3.5 h-11 text-[15px] lg:h-[38px]")}>
            Voir les tables
          </Link>
        </section>
      </div>

      <div className="mt-4 flex items-center justify-between px-1 lg:mt-[17px] lg:px-0">
        <h2 className="text-[17px] leading-6 font-bold">Dernières parties</h2>
        <Link href="/admin/matches" className={cn(LINK, "-my-2 py-2 text-[14.5px] lg:text-[15px]")}>
          Tout voir
        </Link>
      </div>
      {recent.rows.length === 0 ? (
        <p className="mt-2 px-1 text-[15px] text-[#6b6380] lg:px-0">Aucune partie finie pour le moment.</p>
      ) : (
        <ul className={cn("mt-2.5 max-xl:rounded-[18px] max-xl:border-[1.5px] max-xl:border-[#e6e0f2] max-xl:bg-white max-xl:px-3.5 xl:grid xl:grid-cols-3 xl:gap-4", "max-xl:divide-y-[1.2px] max-xl:divide-[#efeaf7]")}>
          {recent.rows.map((match) => (
            <li key={match.roomId} className="flex min-h-[66px] items-center gap-3 py-2 xl:min-h-[72px] xl:rounded-[18px] xl:border-[1.5px] xl:border-[#e6e0f2] xl:bg-white xl:px-3.5">
              <GameIcon game={match.gameId} />
              <NameLines name={matchTitle(match)}>
                {[plural(match.playerCount, "joueur"), match.seconds > 0 && formatDuration(match.seconds), agoText(match.playedAt)]
                  .filter(Boolean)
                  .join(", ")}
              </NameLines>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
