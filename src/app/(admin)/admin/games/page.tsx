import type { Metadata } from "next";

import { GamesBoard, type BoardGame } from "@/components/admin/games-board";
import { count } from "@/components/admin/ui";
import { agoText, formatDuration } from "@/lib/admin/format";
import { getGamesOverview } from "@/lib/admin/queries";
import { requireAdminSession } from "@/lib/admin/session";
import { getClosedRules } from "@/lib/site-rules";
import { gameName, isGamePlayableOnline, playersLabel, variantOf, variantRule } from "@/lib/games/registry";

export const metadata: Metadata = {
  title: "Jeux — Administration",
};

/** The games of the catalogue; one nobody played shows zeros. */
export default async function AdminGamesPage() {
  await requireAdminSession();
  const [rows, closed] = await Promise.all([getGamesOverview(), getClosedRules()]);
  const games = rows.map(
    ({ game, ...row }): BoardGame => ({
      id: game.id,
      slug: game.slug,
      name: gameName(game),
      seats: playersLabel(game),
      state: game.status !== "live" ? "soon" : isGamePlayableOnline(game.slug) ? "online" : "offline",
      variants: (variantOf(game.id)?.values ?? []).map(({ value, label }) => ({ rule: variantRule(game.id, value), name: label ?? String(value) })),
      figures: [
        count(row.matches),
        count(row.players),
        row.avgRating === null ? "—" : count(Math.round(row.avgRating)),
        formatDuration(row.seconds),
        row.lastPlayedAt ? agoText(row.lastPlayedAt) : "jamais",
      ],
    }),
  );
  return <GamesBoard games={games} closed={closed} />;
}
