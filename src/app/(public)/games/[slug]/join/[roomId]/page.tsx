import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";

import ArcadeShell from "@/components/arcade-shell";
import { closedGamePage } from "@/components/closed-game";
import { GameUnavailableNotice } from "@/components/game-unavailable-notice";
import { JoinTable } from "@/components/realtime/match";
import { auth } from "@/lib/auth";
import {
  gameName,
  getGameBySlug,
  isGamePlayableOnline,
  type GameId,
} from "@/lib/games/registry";
import { matchOf } from "@/lib/leaderboard/texts";
import { atGame, gamePreview, preview } from "@/lib/previews/preview";
import { hostWaiting, tableClosed } from "@/lib/previews/table";

interface JoinPageProps {
  params: Promise<{ slug: string; roomId: string }>;
}

export async function generateMetadata({
  params,
}: JoinPageProps): Promise<Metadata> {
  const { slug, roomId } = await params;
  const game = getGameBySlug(slug);
  if (!game) return { title: "Jeux" };
  const host = await hostWaiting(slug, roomId);
  if (!host) {
    return {
      title: `Une ${matchOf(game.id as GameId)}`,
      description: "Viens jouer, ou regarde la partie.",
      ...gamePreview(slug),
    };
  }
  const title = `${host.name} t’attend ${atGame(slug)}`;
  return {
    title,
    description: "Une place est libre à sa table. Touche pour jouer.",
    ...preview(`/api/apercu/table/${slug}/${encodeURIComponent(roomId)}`, title),
  };
}

/** Where an invitation link lands, for every online game. */
export default async function JoinPage({ params }: JoinPageProps) {
  const { slug, roomId } = await params;
  const game = getGameBySlug(slug);
  if (!game) notFound();
  const hidden = await closedGamePage(game.id, { seated: true });
  if (hidden) return hidden;

  if (!isGamePlayableOnline(game.slug)) {
    return (
      <ArcadeShell>
        <div className="dark m-auto p-4">
          <GameUnavailableNotice gameTitle={gameName(game)} backHref="/games" />
        </div>
      </ArcadeShell>
    );
  }

  const [session, closed] = await Promise.all([
    auth.api.getSession({ headers: await headers() }),
    tableClosed(slug, roomId),
  ]);
  return (
    <JoinTable
      gameId={game.slug}
      roomId={roomId}
      closed={closed}
      viewerUserId={session?.user.id ?? ""}
    />
  );
}
