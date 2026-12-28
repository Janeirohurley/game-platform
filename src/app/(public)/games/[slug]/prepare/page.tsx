import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";

import ArcadeShell from "@/components/arcade-shell";
import { FOCUS } from "@/components/arcade-styles";
import { GameUnavailableNotice } from "@/components/game-unavailable-notice";
import { auth } from "@/lib/auth";
import { gameName, getGameBySlug } from "@/lib/games/registry";
import { hasSetup, waysOf } from "@/lib/games/setup";
import { cn } from "cn";
import { PrepareGame } from "./prepare-game";

interface PreparePageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ mode?: string | string[] }>;
}

export async function generateMetadata({
  params,
}: PreparePageProps): Promise<Metadata> {
  const game = getGameBySlug((await params).slug);
  return { title: game ? `Prépare ta partie de ${gameName(game)}` : "Jeux" };
}

/** One page for every game: it only shows what the registry declares. */
export default async function PreparePage({
  params,
  searchParams,
}: PreparePageProps) {
  const game = getGameBySlug((await params).slug);
  if (!game) notFound();

  const ways = waysOf(game);
  const open = game.status === "live" && ways.length > 0;
  if (open && !hasSetup(game)) {
    redirect(
      `/games/${game.slug}/${ways[0].id === "online" ? "play" : "local"}`,
    );
  }

  const { mode } = await searchParams;
  const session = await auth.api.getSession({ headers: await headers() });

  return (
    <ArcadeShell
      header={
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
      }
    >
      {open ? (
        <PrepareGame
          game={game}
          signedIn={Boolean(session)}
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
