import { isDraw, sides } from "@/components/admin/match-view";
import { gameLabel } from "@/components/admin/ui";
import { csvResponse } from "@/lib/admin/csv";
import { stamp } from "@/lib/admin/format";
import { matchFilters } from "@/lib/admin/match-filters";
import { EVERYTHING, listMatches } from "@/lib/admin/queries";
import { requireAdminSession } from "@/lib/admin/session";
import { readParams } from "@/lib/admin/url-params";

export async function GET(request: Request) {
  await requireAdminSession();
  const params = await readParams(
    Promise.resolve(Object.fromEntries(new URL(request.url).searchParams)),
  );
  const { rows } = await listMatches({ ...EVERYTHING, ...matchFilters(params) });
  return csvResponse(
    "parties",
    ["Jeu", "Gagnant", "Contre", "Joueurs", "Points de cote du gagnant", "Durée (secondes)", "Finie le", "Numéro de table"],
    rows.map((match) => [
      gameLabel(match.gameId),
      sides(match).won ?? (isDraw(match) ? "Nulle" : "Sans fiche"),
      sides(match).against,
      match.playerCount,
      match.players[0].ratingChange,
      match.seconds,
      stamp(match.playedAt),
      match.roomId,
    ]),
  );
}
