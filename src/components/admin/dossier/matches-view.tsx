import Link from "next/link";

import { count, signedPoints } from "@/components/wallet/wallet-shared";
import { several } from "@/lib/admin/dossier";
import { getPlay, listAccountMatches, type PayFilter } from "@/lib/admin/dossier-queries";
import { formatDuration, levelProgress } from "@/lib/admin/format";
import { hrefWith } from "@/lib/admin/url-params";
import { cn } from "cn";
import { GameIcon, gameLabel } from "../ui";
import s from "./dossier.module.css";
import { Badge, MatchLine } from "./parts";
import { More } from "./points-view";
import type { View } from "./view";

const FILTERS: [PayFilter, string, string][] = [
  ["all", "", "Toutes"],
  ["paid", "payantes", "Payantes"],
  ["free", "gratuites", "Gratuites"],
];
const streak = (value: number) =>
  value > 0 ? `${several(value, "victoire")} de suite` : value < 0 ? `${several(-value, "défaite")} de suite` : "";

/** « Parties »: how they play, then every match, paid or not. */
export async function MatchesView({ view }: { view: View }) {
  const { user: me, profile } = view.account;
  const filter = FILTERS.find(([, key]) => key === view.parties) ?? FILTERS[0];
  const [play, list] = await Promise.all([getPlay(me.id), listAccountMatches(me.id, { pay: filter[0], limit: view.voir })]);
  const sum = (value: (game: (typeof play.games)[number]) => number) => play.games.reduce((all, game) => all + value(game), 0);
  const played = sum((game) => game.played);
  const seconds = sum((game) => game.seconds);
  const boxes: [string, string][] = [
    ["Parties finies", count(played)],
    ["Victoires", `${played ? Math.round((100 * sum((game) => game.wins)) / played) : 0} %`],
    ["Temps de jeu", seconds ? formatDuration(seconds) : "0 s"],
    ["Résultat en points", signedPoints(play.result)],
  ];
  const level = profile && levelProgress(profile.level, profile.xp);

  return (
    <>
      <section className={s.block}>
        <h2>Son jeu</h2>
        <div className={s.sum}>
          {boxes.map(([label, value]) => (
            <div key={label}>
              <span>{label}</span>
              <b className={s.num}>{value}</b>
            </div>
          ))}
        </div>
        {profile && level && (
          <div className="mt-3">
            <p className="flex flex-wrap justify-between gap-x-3 font-semibold">
              Niveau {count(profile.level)}
              <span className={s.sub}>
                {count(level.done)} XP sur {count(level.needed)}, encore {count(level.left)} pour le niveau {count(level.next)}
              </span>
            </p>
            <div className={s.level} role="progressbar" aria-label={`Niveau ${profile.level}`} aria-valuenow={level.done} aria-valuemax={level.needed}>
              <i style={{ width: `${(100 * level.done) / level.needed}%` }} />
            </div>
            <p className={cn(s.pills, "mt-3 items-center")}>
              <Badge tone="mauve">Cote {count(profile.rating)}</Badge>
              <Badge tone={profile.isPublic ? "green" : "grey"}>{profile.isPublic ? "Profil public" : "Profil privé"}</Badge>
              {!me.isBot && (
                <Badge tone={me.emailVerified ? "grey" : "yellow"}>{me.emailVerified ? "Adresse confirmée" : "Adresse pas confirmée"}</Badge>
              )}
              {profile.isPublic && (
                <Link href={`/profile/${encodeURIComponent(profile.username)}`} className={s.link}>
                  Voir son profil public
                </Link>
              )}
            </p>
          </div>
        )}
        <div className={s.rows}>
          {play.games.map((game) => (
            <div key={game.gameId} className={s.row}>
              <GameIcon game={game.gameId} className={s.game} />
              <span className={s.m}>
                <b>{gameLabel(game.gameId)}</b>
                <span>
                  {[
                    several(game.played, "partie"),
                    game.seconds > 0 && formatDuration(game.seconds),
                    game.stats && streak(game.stats.currentStreak),
                    game.stats && game.stats.bestStreak > 1 && `record ${count(game.stats.bestStreak)} victoires de suite`,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </span>
              </span>
              <span className={cn(s.e, s.w)}>
                <b>{`${count(game.wins)} G, ${count(game.losses)} P${game.draws ? `, ${count(game.draws)} N` : ""}`}</b>
                {game.stats && <span className={s.num}>cote {count(game.stats.rating)}</span>}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className={s.block}>
        <h2>Toutes ses parties</h2>
        <nav className={cn(s.chips, s.flat)} aria-label="Quelles parties">
          {FILTERS.map(([key, parties, label]) => (
            <Link key={key} href={view.link({ parties, voir: "" })} scroll={false} aria-current={filter[0] === key ? "true" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <div className={s.rows}>
          {list.rows.map((match) => (
            <MatchLine key={match.key} match={match} />
          ))}
          {list.rows.length === 0 && <p className={s.empty}>Aucune partie.</p>}
        </div>
        <More view={view} total={list.total} what="parties" />
        {me.isBot && (
          <Link href={hrefWith("/admin/matches", { q: profile?.username })} className={s.link}>
            Voir ses parties dans « Parties »
          </Link>
        )}
      </section>
    </>
  );
}
