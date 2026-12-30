/* eslint-disable @next/next/no-img-element -- small drawings */
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { CircleHelp } from "lucide-react";

import ArcadeShell from "@/components/arcade-shell";
import { BUTTON, BUTTON_YELLOW, FOCUS } from "@/components/arcade-styles";
import { AutoRefresh } from "@/components/leaderboard/auto-refresh";
import s from "@/components/leaderboard/leaderboard.module.css";
import { Line, Podium } from "@/components/leaderboard/rows";
import { RulesButton } from "@/components/leaderboard/rules-window";
import { Face, FOCUS_CARD, GAME_PICTURES } from "@/components/profile/profile-shared";
import { BUTTON_MAUVE, CARD, LILITA } from "@/components/wallet/wallet-shared";
import { auth } from "@/lib/auth";
import type { Board } from "@/lib/leaderboard/board";
import { choiceHref, GAME_ORDER, PERIODS, readChoice, type Choice } from "@/lib/leaderboard/periods";
import { getBoard, MORE_LINES } from "@/lib/leaderboard/read";
import { MIN_OPPONENTS, TROPHIES } from "@/lib/leaderboard/rules";
import {
  BACK_TEXT,
  matchOf,
  nameOf,
  nobodyText,
  PERIOD_NAMES,
  playHref,
  playText,
  previousText,
  rangeText,
  stateText,
} from "@/lib/leaderboard/texts";
import { withRedirect } from "@/lib/validation/redirect";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Classement",
  description: "Les meilleurs joueurs de Game Arena, du jour, de la semaine et du mois.",
};

const YELLOW = cn(BUTTON, BUTTON_YELLOW, "focus-visible:outline-[#5b3fd0]");

const SUMMARY = [
  [TROPHIES.win, "par victoire"],
  [TROPHIES.bigWin, "à 3 joueurs ou plus"],
  [TROPHIES.draw, "pour une partie nulle"],
] as const;

/** What a player who is not ranked still has to do. */
function missingText({ met }: Board, { game, current }: Choice): [string, string] {
  if (!current) return ["Tu n’y es pas", "Ce classement est fini. Joue pour le prochain."];
  const left = MIN_OPPONENTS - met;
  if (left > 0) {
    return [
      `Encore ${left} adversaire${left > 1 ? "s" : ""}`,
      met > 0 ? "Joue contre quelqu’un d’autre pour entrer" : `Joue contre ${left} personnes différentes pour entrer`,
    ];
  }
  return ["Encore 1 trophée", `Gagne une ${matchOf(game)} pour entrer`];
}

/** The reader's place, what is missing, or the invitation to sign up. */
function MyPlace({ board, choice, reader }: {
  board: Board;
  choice: Choice;
  reader: { image?: string | null } | null;
}) {
  if (!reader) {
    return (
      <div className={cn(s.mine, s.action)}>
        <p>
          <strong>Ta place t’attend</strong>
          <span className={s.phone}>Gratuit, sans rien payer</span>
          <span className={s.large}>Crée un compte gratuit pour entrer au classement.</span>
        </p>
        <Link href={withRedirect("/sign-up", "/leaderboard")} className={YELLOW}>
          Créer un compte
        </Link>
      </div>
    );
  }
  if (board.mine) {
    return (
      <div className={cn(s.mine, s.line, s.me)}>
        <span className="sr-only">Ta place : {board.mine.rank}</span>
        <Line row={board.mine} behind={board.behind} />
      </div>
    );
  }
  // Already yellow in the list, or a period where nobody is ranked.
  if (board.podium.length === 0 || board.list.some(({ me }) => me)) return null;

  const [title, text] = missingText(board, choice);
  return (
    <div className={cn(s.mine, s.action)}>
      <span className={s.face}>
        <Face src={reader.image ?? null} />
      </span>
      <p>
        <strong>{title}</strong>
        <span>{text}</span>
      </p>
      <Link href={playHref(choice.game)} className={cn(BUTTON_MAUVE, FOCUS_CARD, s.play)}>
        Jouer
      </Link>
    </div>
  );
}

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // eslint-disable-next-line react-hooks/purity -- a server page, made again for every visit
  const now = Date.now();
  const choice = readChoice(await searchParams, now);
  const { period, game, current } = choice;
  const session = await auth.api.getSession({ headers: await headers() });
  const board = await getBoard(choice, session?.user.id ?? null);

  const empty = board.podium.length === 0;
  const date = current ? undefined : choice.start;
  const other = current
    ? { text: previousText(choice), href: choiceHref({ period, game, date: choice.start - 1 }) }
    : { text: BACK_TEXT[period], href: choiceHref({ period, game }) };

  return (
    <ArcadeShell>
      {current && <AutoRefresh />}
      <div className={s.page}>
        <div className={s.title}>
          <h1 className={LILITA}>Classement</h1>
          <p>
            <span className={s.phone}>{rangeText(choice, now, true)}</span>
            <span className={s.large}>
              {rangeText(choice, now)}, {stateText(choice, now, board.at)}
            </span>
          </p>
          <RulesButton aria-label="Voir la règle" className={cn(s.help, FOCUS)}>
            <CircleHelp aria-hidden="true" />
          </RulesButton>
        </div>

        <div className={s.choices}>
          <nav className={s.tabs} aria-label="Période">
            {PERIODS.map((id) => (
              <Link
                key={id}
                href={choiceHref({ period: id, game })}
                scroll={false}
                aria-current={id === period ? "page" : undefined}
                className={FOCUS}
              >
                {PERIOD_NAMES[id]}
              </Link>
            ))}
          </nav>
          <nav className={s.filters} aria-label="Jeu">
            {[null, ...GAME_ORDER].map((id) => (
              <Link
                key={id ?? "tous"}
                href={choiceHref({ period, game: id, date })}
                scroll={false}
                aria-current={id === game ? "page" : undefined}
                className={FOCUS}
              >
                {id && GAME_PICTURES[id] && <img src={GAME_PICTURES[id]} alt="" />}
                {id ? nameOf(id) : "Tous"}
              </Link>
            ))}
          </nav>
        </div>

        <div className={cn(s.board, empty && s.empty)}>
          <Podium rows={board.podium} />

          <div className={s.rest}>
            {board.list.length > 0 && (
              <div className={cn(CARD, s.list)}>
                <ol start={4} aria-label="Places suivantes">
                  {board.list.map((row) => (
                    <li key={row.rank} className={cn(s.line, row.me && s.me)}>
                      <Line row={row} />
                    </li>
                  ))}
                </ol>
                {board.below > 0 && (
                  <Link
                    href={choiceHref({ period, game, date, more: choice.more + 1 })}
                    scroll={false}
                    replace
                    className={cn(s.more, "rounded", FOCUS_CARD)}
                  >
                    Voir plus
                    <span className="sr-only"> : {Math.min(board.below, MORE_LINES)} places de plus</span>
                  </Link>
                )}
              </div>
            )}

            {current && !empty && board.podium.length < 3 && (
              <section className={cn(CARD, s.message, s.few)}>
                <h2 className={LILITA}>Il reste des places</h2>
                <p>
                  Joue contre {MIN_OPPONENTS} personnes différentes
                  <br />
                  pour entrer au classement.
                </p>
                <Link href={playHref(game)} className={YELLOW}>
                  Trouver une partie
                </Link>
              </section>
            )}

            {empty && (
              <section className={cn(CARD, s.message, s.nobody)}>
                <img src="/pieces/trophee.svg" alt="" />
                <h2 className={LILITA}>{nobodyText(choice)}</h2>
                <p>
                  Aucune {matchOf(game)} {current ? "ne compte encore." : "n’a compté."}
                  {current && (
                    <>
                      <br />
                      La première place est à prendre.
                    </>
                  )}
                </p>
                <Link href={playHref(game)} className={YELLOW}>
                  {playText(game)}
                </Link>
                <Link href={other.href} scroll={false} className={cn(s.otherInside, "rounded", FOCUS_CARD)}>
                  {other.text}
                </Link>
              </section>
            )}

            <Link href={other.href} scroll={false} className={cn(s.other, "rounded", FOCUS)}>
              {other.text}
            </Link>

            <MyPlace board={board} choice={choice} reader={session?.user ?? null} />
          </div>
        </div>

        {!empty && (
          <section className={cn(CARD, s.summary)} aria-label="Comment gagner des trophées">
            <dl>
              {SUMMARY.map(([trophies, text]) => (
                <div key={text}>
                  <dt className={LILITA}>
                    <img src="/pieces/trophee.svg" alt="" />
                    {trophies}
                  </dt>
                  <dd>
                    <strong>{trophies > 1 ? "trophées" : "trophée"}</strong>
                    {text}
                  </dd>
                </div>
              ))}
            </dl>
            <RulesButton className={cn(BUTTON_MAUVE, FOCUS_CARD, s.ruleButton)}>Voir toute la règle</RulesButton>
          </section>
        )}
      </div>
    </ArcadeShell>
  );
}
