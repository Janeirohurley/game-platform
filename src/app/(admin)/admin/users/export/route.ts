import { csvResponse } from "@/lib/admin/csv";
import { stamp, isBanned } from "@/lib/admin/format";
import { EVERYTHING, listUsers, USER_FILTERS } from "@/lib/admin/queries";
import { requireAdminSession } from "@/lib/admin/session";
import { readParams } from "@/lib/admin/url-params";

export async function GET(request: Request) {
  await requireAdminSession();
  const { text, oneOf } = await readParams(
    Promise.resolve(Object.fromEntries(new URL(request.url).searchParams)),
  );
  const { rows } = await listUsers({
    ...EVERYTHING,
    search: text("q"),
    filter: oneOf("filter", USER_FILTERS) ?? "all",
  });
  return csvResponse(
    "utilisateurs",
    ["Pseudo", "Nom", "Adresse mail", "Rôle", "État", "Points", "Dernière partie", "Inscrit le"],
    rows.map((user) => [
      user.gamerTag,
      user.name,
      user.isBot ? null : user.email,
      user.isBot ? "Robot" : user.role === "admin" ? "Admin" : "Joueur",
      user.deletionRequestedAt ? "À supprimer" : isBanned(user) ? "Désactivé" : user.emailVerified ? "Actif" : "Pas confirmé",
      user.isBot ? null : user.balanceMinor,
      user.lastPlayedAt && stamp(user.lastPlayedAt),
      stamp(user.createdAt),
    ]),
  );
}
