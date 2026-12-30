import { csvResponse } from "@/lib/admin/csv";
import { stamp } from "@/lib/admin/format";
import { EVERYTHING, listGamers } from "@/lib/admin/queries";
import { requireAdminSession } from "@/lib/admin/session";
import { readParams } from "@/lib/admin/url-params";

export async function GET(request: Request) {
  await requireAdminSession();
  const { text } = await readParams(
    Promise.resolve(Object.fromEntries(new URL(request.url).searchParams)),
  );
  const { rows } = await listGamers({
    ...EVERYTHING,
    search: text("q"),
    robots: text("filter") === "robots",
  });
  return csvResponse(
    "joueurs",
    ["Pseudo", "Nom", "Adresse mail", "Niveau", "XP", "Cote", "Parties", "Gagnées", "Perdues", "Nulles", "Temps de jeu (min)", "Profil", "Dernière partie", "Inscrit le"],
    rows.map((gamer) => [
      gamer.username,
      gamer.displayName ?? gamer.accountName,
      gamer.isBot ? null : gamer.accountEmail,
      gamer.level,
      gamer.xp,
      gamer.rating,
      gamer.gamesPlayed,
      gamer.wins,
      gamer.losses,
      gamer.draws,
      Math.round(gamer.totalPlaySeconds / 60),
      gamer.isPublic ? "Public" : "Privé",
      gamer.lastPlayedAt && stamp(gamer.lastPlayedAt),
      stamp(gamer.createdAt),
    ]),
  );
}
