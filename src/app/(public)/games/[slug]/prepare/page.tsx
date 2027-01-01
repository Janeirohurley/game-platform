import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";

import ArcadeShell from "@/components/arcade-shell";
import { FOCUS } from "@/components/arcade-styles";
import { SeatBanner } from "@/components/seat-banner";
import { closedGamePage } from "@/components/closed-game";
import { GameUnavailableNotice } from "@/components/game-unavailable-notice";
import { auth } from "@/lib/auth";
import { gameName, getGameBySlug, openGame, playersLabel, type GameId } from "@/lib/games/registry";
import { matchOf } from "@/lib/leaderboard/texts";
import { gamePreview } from "@/lib/previews/preview";
import { getClosedRules } from "@/lib/site-rules";
import { getPaidRules } from "@/lib/wallet/paid-rules";
import { hasSetup, waysOf } from "@/lib/games/setup";
import { cn } from "cn";
import { PrepareGame } from "./prepare-game";

interface PreparePageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({
  params,
}: PreparePageProps): Promise<Metadata> {
  const game = getGameBySlug((await params).slug);
  if (!game) return { title: "Jeux" };
  return {
    title: `Prépare ta ${matchOf(game.id as GameId)}`,
    description: `${playersLabel(game)}. Viens jouer sur Game Arena.`,
    ...gamePreview(game.slug),
  };
}

/** One page for every game: it only shows what the registry declares. */
export default async function PreparePage({
  params,
  searchParams,
}: PreparePageProps) {
  const entry = getGameBySlug((await params).slug);
  if (!entry) notFound();
  const game = openGame(entry, await getClosedRules());
  const closed = await closedGamePage(game.id);
  if (closed) return closed;

  const ways = waysOf(game);
  const open = game.status === "live" && ways.length > 0;
  if (open && !hasSetup(game)) {
    redirect(
      `/games/${game.slug}/${ways[0].id === "online" ? "play" : "local"}`,
    );
  }

  const { mode, monnaie, prix } = await searchParams;
  const [session, paid] = await Promise.all([
    auth.api.getSession({ headers: await headers() }),
    getPaidRules(),
  ]);

  return (
    <ArcadeShell
      header={
        <>
        <SeatBanner />
        <header className="mx-auto flex h-14 w-full max-w-[1520px] shrink-0 items-center justify-end px-4 lg:h-[72px] lg:justify-start lg:px-10 xl:px-16">
          <Link
            href="/games"
            className={cn(
              FOCUS,
              "flex min-h-11 items-center gap-1.5 rounded-lg font-medium text-[#d9d0ff] transition-colors hover:text-white",
            )}
          >
            <HugeiconsIcon icon={ArrowLeft01Icon} size={18} strokeWidth={2} />
            Changer de jeu
          </Link>
        </header>
        </>
      }
    >
      {open ? (
        <PrepareGame
          game={game}
          signedIn={Boolean(session)}
          paid={paid}
          asked={{ money: String(monnaie ?? ""), price: String(prix ?? "") }}
          askedWay={ways.find(({ id }) => id === mode)?.id}
        />
      ) : (
        <div className="dark m-auto p-4">
          <GameUnavailableNotice
            gameTitle={gameName(game)}
            backHref="/games"
          />
        </div>
      )}
    </ArcadeShell>
  );
}
