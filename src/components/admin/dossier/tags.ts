import type { RelationRow } from "@/lib/admin/dossier-queries";

/** « Même connexion » is to look at; the referral is only good to know. */
export const tagsOf = ({ linked, invited, inviter }: Pick<RelationRow, "linked" | "invited" | "inviter">) =>
  [linked && "Même connexion", invited && "Invité par lui", inviter && "Qui l’a invité"].filter((tag) => typeof tag === "string");
