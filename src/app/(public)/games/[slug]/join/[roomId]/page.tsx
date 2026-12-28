import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import ArcadeShell from "@/components/arcade-shell";
import { GameUnavailableNotice } from "@/components/game-unavailable-notice";
import { JoinTable } from "@/components/realtime/match";
import { auth } from "@/lib/auth";
import {
  gameName,
  getGameBySlug,
  isGamePlayableOnline,
} from "@/lib/games/registry";

interface JoinPageProps {
  params: Promise<{ slug: string; roomId: string }>;
}

export async function generateMetadata({
  params,
}: JoinPageProps): Promise<Metadata> {
  const game = getGameBySlug((await params).slug);
  return {
    title: game ? `Une table t’attend · ${gameName(game)}` : "Jeux",
    description: "Viens jouer à ma table, ou regarde la partie.",
  };
}

/** Where an invitation link lands, for every online game. */
export default async function JoinPage({ params }: JoinPageProps) {
  const { slug, roomId } = await params;
  const game = getGameBySlug(slug);
  if (!game) notFound();

  if (!isGamePlayableOnline(game.slug)) {
    return (
      <ArcadeShell>
        <div className="dark m-auto p-4">
          <GameUnavailableNotice gameTitle={gameName(game)} backHref="/games" />
        </div>
      </ArcadeShell>
    );
  }

  const session = await auth.api.getSession({ headers: await headers() });
  return (
    <JoinTable
      gameId={game.slug}
      roomId={roomId}
      viewerUserId={session?.user.id ?? ""}
    />
  );
}
