import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AdminIcon } from "@/components/admin/icons";
import { against, OUTCOMES, ratingText } from "@/components/admin/match-view";
import {
  BLOCK,
  BUTTON_MAUVE,
  count,
  Counter,
  Face,
  GameIcon,
  gameLabel,
  LINES,
  LINK,
  List,
  NameLines,
  PageHeader,
  Pill,
  TALL,
} from "@/components/admin/ui";
import { SheetActions } from "@/components/admin/user-row-actions";
import { plural } from "@/components/profile/profile-shared";
import { agoText, formatDate, formatDay, formatDuration, isBanned, levelProgress } from "@/lib/admin/format";
import { deletionDay } from "@/lib/account/deletion";
import { getUserBalance } from "@/lib/admin/points-queries";
import { getGamerDetail } from "@/lib/admin/queries";
import { requireAdminSession } from "@/lib/admin/session";
import { hrefWith } from "@/lib/admin/url-params";
import { cn } from "cn";

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${decodeURIComponent(username)} — Administration` };
}

/** One player: level, results, last matches, and what an admin can do. */
export default async function AdminGamerPage({ params }: Props) {
  const session = await requireAdminSession();
  const detail = await getGamerDetail(decodeURIComponent((await params).username));
  if (!detail) notFound();

  const { gamer, perGame, recentMatches } = detail;
  const balance = gamer.isBot ? 0 : await getUserBalance(gamer.userId);
  const banned = isBanned(gamer);
  const level = levelProgress(gamer.level, gamer.xp);
  const journal = hrefWith("/admin/audit", { target: gamer.userId });
  const publicProfile = `/profile/${encodeURIComponent(gamer.username)}`;
  const allMatches = hrefWith("/admin/matches", { q: gamer.username });
  const streak = (value: number) =>
    value > 0 ? `${value} de suite` : value < 0 ? `${plural(-value, "défaite")} de suite` : "—";
  const record = (row: { wins: number; losses: number; draws: number }) =>
    `${count(row.wins)} G, ${count(row.losses)} P${row.draws ? `, ${count(row.draws)} N` : ""}`;
  const heading = "mb-2.5 px-1 text-[17px] leading-6 font-bold lg:px-0";

  return (
    <>
      <PageHeader
        title={`@${gamer.username}`}
        subtitle={
          <>
            <Link href="/admin/gamers" className="rounded hover:underline">
              Joueurs
            </Link>{" "}
            › {gamer.isBot ? "Robot" : `${gamer.accountName}, ${gamer.accountEmail}`}
          </>
        }
        phoneSubtitle={gamer.isBot ? "Robot" : `${gamer.accountName}, ${gamer.accountEmail}`}
      />

      {banned && (
        <p role="status" className="mb-3 rounded-[14px] bg-[#fde8e5] px-4 py-3 text-[15px] leading-[22px] font-semibold break-words text-[#a92318] lg:mb-4">
          {gamer.banExpires ? `Compte désactivé jusqu’au ${formatDate(gamer.banExpires)}.` : "Compte désactivé pour toujours."}
          {gamer.banReason && ` Raison : ${gamer.banReason}`}
        </p>
      )}

      {gamer.deletionRequestedAt && (
        <p role="status" className="mb-3 rounded-[14px] bg-[#fff1c2] px-4 py-3 text-[15px] leading-[22px] font-semibold text-[#6b4a00] lg:mb-4">
          Compte à supprimer le {formatDay(deletionDay(gamer.deletionRequestedAt))}, sauf si le joueur se reconnecte avant.
        </p>
      )}

      <section className={cn(BLOCK, "flex flex-wrap items-center gap-x-[22px] gap-y-4 px-3.5 py-3.5 lg:px-[26px] lg:py-[18px]")}>
        <Face src={gamer.image} robot={gamer.isBot} className="size-[60px] lg:size-[88px]" />
        <div className="min-w-0 flex-1 basis-44 xl:max-w-[384px]">
          <p className="flex flex-wrap items-baseline justify-between gap-x-2 lg:justify-start">
            <span className={"text-[16.5px] font-bold lg:font-(family-name:--font-lilita) lg:text-[26px] lg:font-normal"}>
              Niveau {gamer.level}
            </span>
            <span className="text-sm text-[#6b6380] lg:text-[15px]">
              {level.done} XP sur {level.needed}
              <span className="max-lg:hidden">
                , encore {level.left} pour le niveau {level.next}
              </span>
            </span>
          </p>
          <div
            role="progressbar"
            aria-label={`Niveau ${gamer.level}`}
            aria-valuenow={level.done}
            aria-valuemax={level.needed}
            className="mt-1 h-2.5 overflow-hidden rounded-full bg-[#e6e0f2] lg:h-3"
          >
            <div className="h-full rounded-full bg-[#5b3fd0]" style={{ width: `${(level.done / level.needed) * 100}%` }} />
          </div>
          <p className="mt-2.5 flex flex-wrap gap-2.5">
            <Pill tone={gamer.isPublic ? "green" : "grey"}>{gamer.isPublic ? "Public" : "Privé"}</Pill>
            {gamer.role === "admin" && <Pill tone="dark">Admin</Pill>}
            {gamer.isBot ? (
              <Pill tone="mauve">Robot</Pill>
            ) : gamer.emailVerified ? (
              <span className="max-lg:hidden">
                <Pill tone="grey">Adresse confirmée</Pill>
              </span>
            ) : (
              <Pill tone="yellow">Adresse pas confirmée</Pill>
            )}
          </p>
        </div>
        <div className="grid w-full grid-cols-2 gap-x-3 md:ml-auto md:w-auto md:grid-cols-[auto_auto] md:gap-y-3">
          <SheetActions
            account={{
              id: gamer.userId,
              name: gamer.username,
              gamerTag: gamer.username,
              isBot: gamer.isBot,
              isAdmin: gamer.role === "admin",
              isMe: gamer.userId === session.user.id,
              banned,
              leaving: gamer.deletionRequestedAt !== null,
              balanceMinor: balance,
            }}
            />
          <Link href={journal} className={cn(BUTTON_MAUVE, TALL, "max-md:hidden md:order-1")}>
            Journal
          </Link>
          {gamer.isPublic && (
            <Link
              href={publicProfile}
              className={cn(BUTTON_MAUVE, TALL, "order-2 max-md:mt-1.5 max-[359px]:text-[13px] max-md:justify-start max-md:bg-transparent max-md:px-0 max-md:text-[#5b3fd0] md:order-4")}
            >
              <AdminIcon name="site" className="max-md:hidden" />
              <span className="md:hidden">Voir son profil public</span>
              <span className="max-md:hidden">Profil public</span>
            </Link>
          )}
        </div>
      </section>

      <div className="mt-2.5 grid grid-cols-2 gap-2 lg:mt-4 lg:grid-cols-5 lg:gap-4">
        <Counter label="Cote" value={count(gamer.rating)} />
        <Counter label="Parties" value={count(gamer.gamesPlayed)} />
        <Counter
          label="Victoires"
          value={gamer.gamesPlayed ? `${Math.round((gamer.wins / gamer.gamesPlayed) * 100)} %` : "—"}
        />
        <Counter label="Temps de jeu" value={formatDuration(gamer.totalPlaySeconds)} className={gamer.isBot ? undefined : "max-lg:order-2 max-lg:col-span-2"} />
        {!gamer.isBot && <Counter label="Points" value={count(balance)} className="max-lg:order-1" />}
      </div>

      <div className="mt-4 grid items-start gap-4 lg:mt-5 lg:gap-6 xl:grid-cols-[minmax(0,640fr)_minmax(0,464fr)]">
        <section className="min-w-0">
          <h2 className={heading}>Par jeu</h2>
          {perGame.length === 0 ? (
            <p className={cn(BLOCK, "p-5 text-[15px] text-[#6b6380]")}>Aucune partie en ligne finie.</p>
          ) : (
            <List
              compact
              label="Par jeu"
              rows={perGame}
              rowKey={(row) => row.gameId}
              rowClass="h-14"
              columns={[
                {
                  title: "Jeu",
                  cell: (row) => (
                    <span className="flex items-center gap-3 font-bold">
                      <GameIcon game={row.gameId} className="lg:size-[34px]" />
                      {gameLabel(row.gameId)}
                    </span>
                  ),
                },
                { title: "Parties", className: "text-right font-semibold tabular-nums", cell: (row) => count(row.gamesPlayed) },
                { title: "Bilan", className: "pl-3 text-[#6b6380] whitespace-nowrap", cell: record },
                { title: "Cote", className: "text-right font-semibold tabular-nums", cell: (row) => count(row.rating) },
                {
                  title: "Série",
                  className: "pl-3 text-[#6b6380]",
                  cell: (row) => <span title={`La plus longue : ${row.bestStreak}. Temps de jeu : ${formatDuration(row.totalPlaySeconds)}`}>{streak(row.currentStreak)}</span>,
                },
              ]}
              block={(row) => (
                <span className="flex min-h-[66px] items-center gap-3 py-2">
                  <GameIcon game={row.gameId} />
                  <NameLines name={gameLabel(row.gameId)}>
                    {plural(row.gamesPlayed, "partie")}, {record(row)}
                  </NameLines>
                  <span className="text-right">
                    <span className="block text-base leading-5 font-bold tabular-nums">{count(row.rating)}</span>
                    <span className="block text-[13px] leading-[18px] text-[#6b6380]">{streak(row.currentStreak)}</span>
                  </span>
                </span>
              )}
            />
          )}
        </section>

        <section className="min-w-0">
          <h2 className={heading}>Dernières parties</h2>
          <div className={cn(BLOCK, "px-3.5 lg:px-[22px]")}>
            {recentMatches.length === 0 ? (
              <p className="py-5 text-[15px] text-[#6b6380]">Aucune partie en ligne finie.</p>
            ) : (
              <>
                <ul className={LINES}>
                  {recentMatches.map((match) => {
                    const me = match.players.find((player) => player.userId === gamer.userId)!;
                    const { label, tone } = OUTCOMES[me.outcome];
                    return (
                      <li key={match.roomId} className="flex min-h-[62px] items-center gap-4 py-2">
                        <span className="w-[68px] shrink-0">
                          <Pill tone={tone}>{label}</Pill>
                        </span>
                        <NameLines name={`${gameLabel(match.gameId)} contre ${against(match, me, "@")}`}>
                          {[ratingText(me.ratingChange), match.seconds > 0 && formatDuration(match.seconds), agoText(match.playedAt)]
                            .filter(Boolean)
                            .join(", ")}
                        </NameLines>
                      </li>
                    );
                  })}
                </ul>
                <Link href={allMatches} className={cn(LINK, "mb-2 inline-block py-3 text-[15px]")}>
                  Voir toutes ses parties
                </Link>
              </>
            )}
          </div>
        </section>
        <Link href={journal} className={cn(LINK, "w-fit px-1 py-2 text-[15px] md:hidden")}>
          Voir son historique dans le journal
        </Link>
      </div>
    </>
  );
}
