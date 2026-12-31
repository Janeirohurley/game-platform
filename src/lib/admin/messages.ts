import { APIError } from "better-auth/api";
import { ZodError } from "zod";

import { points } from "@/components/wallet/wallet-shared";
import { WalletError, type WalletErrorCode } from "@/lib/wallet/errors";

const GENERAL = "Ça n’a pas marché. Réessaie dans un moment.";
const FORBIDDEN = "Tu n’as pas le droit de faire ça.";

const WALLET: Partial<Record<WalletErrorCode, string>> = {
  unauthorized: "Tu n’es plus connecté. Reconnecte-toi.",
  forbidden: FORBIDDEN,
  not_found: "C’est introuvable. Actualise la page.",
  validation: "Ces informations ne vont pas. Vérifie-les.",
  insufficient_funds: "Ce joueur n’a pas assez de points.",
  invalid_state: "Cette demande a déjà changé. Actualise la page.",
  idempotency_conflict: "C’est déjà fait. Actualise la page.",
  rate_limited: "Trop de demandes. Attends un peu, puis réessaie.",
};

const ACCOUNT: Record<string, string> = {
  YOU_CANNOT_BAN_YOURSELF: "Tu ne peux pas désactiver ton propre compte.",
  USER_NOT_FOUND: "Ce compte n’existe plus.",
};

/** A French sentence for the screen and the journal; a cause we do not know gets a general one. */
export function adminMessage(error: unknown): string {
  if (error instanceof WalletError && error.code === "budget_low") {
    return `Le budget n’a que ${points(Number(error.details?.balance ?? 0))}. Recharge-le d’abord.`;
  }
  if (error instanceof WalletError && error.details?.gift) {
    return "Les points offerts par le parrainage servent à jouer. Ils ne se changent pas en argent.";
  }
  if (error instanceof WalletError && error.details?.reason === "frozen") return "Ses points sont bloqués.";
  if (error instanceof WalletError && error.details?.excluded) return "Ce compte est exclu. Lève d’abord l’exclusion.";
  if (error instanceof WalletError && error.details?.unseen) {
    return "Les points de ce joueur sont bloqués. Vérifie son dossier avant de noter ce retrait payé.";
  }
  if (error instanceof WalletError && error.details?.own) {
    return "C’est ton propre compte. Un autre administrateur doit le faire.";
  }
  if (error instanceof WalletError && error.details?.takenBy) {
    return `${error.details.takenBy} a accepté cette demande. Seule cette personne peut la payer ou la refuser.`;
  }
  if (error instanceof WalletError) return WALLET[error.code] ?? GENERAL;
  if (error instanceof ZodError) return WALLET.validation!;
  if (error instanceof APIError) {
    const code = String(error.body?.code ?? "");
    return ACCOUNT[code] ?? (code.startsWith("YOU_ARE_NOT_ALLOWED") ? FORBIDDEN : GENERAL);
  }
  return GENERAL;
}
