import { toast } from "sonner";

import { FOCUS } from "@/components/arcade-styles";
import { WalletApiError } from "@/lib/wallet/api-client";
import { FROZEN, ofName } from "@/lib/games/paid";
import { gameName, getGameBySlug } from "@/lib/games/registry";
import type { PaidMovement } from "@/lib/wallet/queries";
import type { WalletErrorCode } from "@/lib/wallet/errors";
import { cn } from "cn";

export const LILITA = "font-(family-name:--font-lilita)";
export const CARD =
  "rounded-[24px] bg-[#fffdf7] px-5 text-[#14102b] shadow-[0_10px_26px_#14102b80] lg:rounded-[28px] lg:px-9";
export const CARD_TITLE = cn(LILITA, "text-[25px] leading-none lg:text-[34px]");
export const LINES = "divide-y-[1.5px] divide-[#ece7f7]";
export const FIELD =
  "w-full rounded-[14px] border-[2.5px] border-[#d5cee9] bg-white px-4 text-[#14102b] outline-none placeholder:text-[#a59dbd] focus-visible:border-[#5b3fd0] aria-invalid:border-[#d8382a] lg:rounded-[16px]";
export const BUTTON_MAUVE =
  "flex cursor-pointer items-center justify-center rounded-[18px] bg-[#ece7f7] font-bold whitespace-nowrap text-[#14102b] shadow-[0_4px_0_#c4bbe0] transition-transform active:translate-y-0.5 motion-reduce:transition-none";
/** The dark round buttons: refresh, previous, next. */
export const BUTTON_ROUND = cn(
  "grid shrink-0 cursor-pointer place-items-center rounded-full border border-white/20 bg-[#191338] transition-colors hover:bg-[#2b2158] disabled:cursor-not-allowed motion-reduce:transition-none",
  FOCUS,
);

/** The French space between thousands is too thin for these fonts. */
export const wide = (text: string) => text.replaceAll("\u202f", "\u00a0");

export const count = (value: number) => wide(value.toLocaleString("fr-FR"));

export const points = (value: number) =>
  `${count(value)} ${Math.abs(value) < 2 ? "point" : "points"}`;

/** « +1 000 », « −50 » : the sign comes from what really moved in the wallet. */
export function signedPoints(delta: number): string {
  if (delta === 0) return "0";
  return `${delta > 0 ? "+" : "−"}${count(Math.abs(delta))}`;
}

const ERRORS: Partial<Record<WalletErrorCode, string>> = {
  unauthorized: "Tu n’es plus connecté. Reconnecte-toi.",
  forbidden: "Tu n’as pas le droit de faire ça.",
  not_found: "Ce mouvement est introuvable.",
  validation: "Ces informations ne vont pas. Vérifie-les.",
  idempotency_conflict: "Cette demande est déjà partie.",
  insufficient_funds: "Tu n’as pas assez de points.",
  invalid_state: "Ce n’est pas possible pour le moment.",
  rate_limited: "Trop de demandes. Attends un peu, puis réessaie.",
};

const FIELDS: Record<string, string> = {
  reference: "Cette référence ne va pas. Recopie-la depuis le message de paiement.",
  payerNumber: "Ce numéro ne va pas. Écris seulement les chiffres.",
};

/** The messages of the server are in English: only their code is used. */
export function errorText(error: unknown): string {
  if (error instanceof WalletApiError) {
    if (error.status === 0) return "Pas de réseau. Vérifie ta connexion.";
    const minimum = error.details?.minWithdrawalPoints;
    if (typeof minimum === "number") return `Le minimum est ${points(minimum)}.`;
    if (typeof error.details?.secretCode === "string") return error.details.secretCode;
    if (error.details?.closed) return "C’est fermé pour le moment.";
    if (error.details?.reason === "frozen") return FROZEN;
    if (error.details?.gift) return "Les points offerts par le parrainage servent à jouer. Ils ne se retirent pas.";
    if (error.details?.deposit === "reference") return "Cette référence a déjà servi. Vérifie-la.";
    if (error.details?.deposit === "price") return "Le prix vient de changer. Regarde le nouveau nombre de points.";
    const field = FIELDS[String(error.details?.field)];
    if (field) return field;
    const text = ERRORS[error.code];
    if (text) return text;
  }
  return "Ça n’a pas marché. Réessaie.";
}

/** Above both withdrawal forms: what can leave, and why it is not the whole balance. */
export function CanWithdraw({ balance, gift, className }: { balance: number; gift: number; className?: string }) {
  return (
    <p className={cn("text-[15px] leading-5 text-[#6b6380] lg:text-[17px] lg:leading-6", className)}>
      {gift === 0 ? (
        <>Solde disponible : {points(balance)}</>
      ) : (
        <>
          Tu peux retirer : <strong className="text-[#14102b]">{points(balance)}</strong>.{" "}
          {gift === 1 ? "1 point offert par le parrainage sert" : `${points(gift)} offerts par le parrainage servent`} à jouer, sans pouvoir être{" "}
          {gift === 1 ? "retiré" : "retirés"}.
        </>
      )}
    </p>
  );
}

export function showWalletError(error: unknown): void {
  toast.error(errorText(error));
}

type Tone = "wait" | "good" | "bad" | "plain";

const TONES: Record<Tone, string> = {
  wait: "bg-[#fff0bf] text-[#6b4700]",
  good: "bg-[#e2f5ea] text-[#0b6b3a]",
  bad: "bg-[#fde8e5] text-[#a51d12]",
  plain: "bg-[#e0d9fa] text-[#432a9c]",
};

/** The same without the pill, on a phone. */
export const TONE_TEXT: Record<Tone, string> = {
  wait: "text-[#6b4700]",
  good: "text-[#0b7a41]",
  bad: "text-[#a51d12]",
  plain: "text-[#432a9c]",
};

export function Pill({ tone, children }: { tone: Tone; children: string }) {
  return (
    <span
      className={cn(
        "inline-block w-fit rounded-full px-3 py-0.5 text-[13px] leading-5 font-bold whitespace-nowrap lg:px-3.5 lg:py-1 lg:text-[15px]",
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

export const STATUSES: Record<string, { label: string; tone: Tone }> = {
  created: { label: "Créé", tone: "wait" },
  pending: { label: "En attente", tone: "wait" },
  processing: { label: "En cours", tone: "wait" },
  succeeded: { label: "Réussi", tone: "good" },
  failed: { label: "Échoué", tone: "bad" },
  cancelled: { label: "Annulé", tone: "plain" },
  expired: { label: "Expiré", tone: "plain" },
  refunded: { label: "Rendu", tone: "plain" },
  reversed: { label: "Repris", tone: "plain" },
};

export const statusOf = (status: string) =>
  STATUSES[status] ?? { label: status, tone: "plain" as const };

/** The kinds offered in the filter. */
export const TYPES: Record<string, string> = {
  deposit: "Points ajoutés",
  withdrawal: "Retrait",
  stake: "Entrée",
  payout: "Partie gagnée",
  refund: "Points rendus",
  adjustment: "Ajustement",
};

/** Not in the filter of the players; the last three are never theirs. */
export const OTHER_TYPES: Record<string, string> = {
  referral: "Parrainage",
  payment: "Paiement",
  reversal: "Reprise",
  recharge: "Recharge du budget",
  withdrawal_paid: "Retrait payé",
  opening: "Ouverture du budget",
};

/** What the player bought is written by an administrator, as an adjustment. */
export function kindOf(type: string, delta: number, metadata?: unknown): string {
  const about = metadata as { referralId?: unknown; kind?: unknown } | null | undefined;
  if (type === "adjustment" && about?.referralId) return "referral";
  if (type === "adjustment" && about?.kind === "agent" && delta < 0) return "withdrawal";
  return type === "adjustment" && delta > 0 ? "deposit" : type;
}

export function kindLabel(type: string, delta: number, metadata?: unknown): string {
  const about = metadata as { kind?: unknown; reason?: unknown } | null | undefined;
  // « Retrait chez l’agent 1042 ».
  if (["agent", "commission", "agent_cash"].includes(String(about?.kind)) && typeof about?.reason === "string") return about.reason;
  const kind = kindOf(type, delta, metadata);
  return TYPES[kind] ?? OTHER_TYPES[kind] ?? kind;
}

/** « Entrée, Ludo », « Partie gagnée, Ludo », « Entrée rendue, Dames ». */
export function matchTitle(type: string, match: PaidMovement): string {
  const title =
    match.reason === "draw" && type === "payout"
      ? "Part d’un joueur parti"
      : type === "stake"
        ? "Entrée"
        : type === "payout"
          ? "Partie gagnée"
          : "Entrée rendue";
  const game = getGameBySlug(match.gameId);
  return `${title}, ${game ? gameName(game) : match.gameId}`;
}

const BACK: Record<string, string> = {
  left: "Tu es parti avant le début",
  closed: "Table fermée",
  outage: "Panne du site",
  abandoned: "Plus personne n’était connecté",
  admin: "Rendue par le système",
};

/** « Table d’Aline », « Contre Aline et Kevin », « Partie nulle contre Eric ». */
export function matchText(type: string, match: PaidMovement): string {
  if (type === "stake") {
    return match.hostName ? `Table ${ofName(match.hostName)}` : "Ta table";
  }
  const others = new Intl.ListFormat("fr").format(match.others);
  if (match.reason === "draw") {
    return others ? `Partie nulle contre ${others}` : "Partie nulle";
  }
  return match.reason
    ? (BACK[match.reason] ?? "Entrée rendue")
    : others
      ? `Contre ${others}`
      : "Partie gagnée";
}

/** « 28 déc., 09:12 », with the year when it is another one. */
export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(date)
    .replace(" à ", ", ");
}

export const formatDay = (value: Date | string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" }).format(
    new Date(value),
  );

const DOOR =
  "M5 20V5.5A1.5 1.5 0 0 1 6.5 4h11A1.5 1.5 0 0 1 19 5.5V20M2.5 20h19M15 11.5v1.5";

const KINDS: Record<string, { color: string; path: string }> = {
  payout: { color: "bg-[#12a35a]", path: "M12 19V5M6 11l6-6 6 6" },
  stake: { color: "bg-[#5b3fd0]", path: "M12 5v14M6 13l6 6 6-6" },
  withdrawal: { color: "bg-[#fb7a1c]", path: DOOR },
  deposit: { color: "bg-[#c98a05]", path: "M12 5v14M5 12h14" },
  referral: { color: "bg-[#d63384]", path: "M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-5 0-5-4-2.5-4S12 7 12 7s0-4 2.5-4S17 7 12 7" },
  refund: { color: "bg-[#1f7fe0]", path: "M20 12a8 8 0 1 1-2.5-5.8L20 8.5M20 4v4.5h-4.5" },
};
const OTHER = { color: "bg-[#6b6380]", path: "M5 9h14M5 15h14" };

/** The round picture of a movement. */
export function KindIcon({ kind, className }: { kind: string; className?: string }) {
  const { color, path } = KINDS[kind] ?? OTHER;
  return (
    <span
      className={cn("grid shrink-0 place-items-center rounded-full text-white", color, className)}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="size-[52%]"
      >
        <path d={path} />
      </svg>
    </span>
  );
}
