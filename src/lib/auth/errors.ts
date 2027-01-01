import { LEGAL } from "@/lib/legal";

/**
 * French, user-facing messages for the auth errors we actually expect.
 *
 * Two hard rules:
 *  - never surface a raw Better Auth message (it can leak internals);
 *  - never reveal in the INITIAL magic-link response whether the address
 *    matches an existing account. That is why `sendMagicLink` is only
 *    ever described in generic terms here, and the request itself always
 *    resolves to the same confirmation screen.
 */

/** Better Auth error codes → French copy. */
const AUTH_ERROR_MESSAGES: Record<string, string> = {
  NO_ANSWER: "Le site n’a pas répondu. Vérifie ton réseau, puis réessaie.",
  INVALID_TOKEN:
    "Ce lien de connexion est invalide ou a déjà été utilisé. Il t’en faut un nouveau.",
  EXPIRED_TOKEN: "Ce lien de connexion a expiré. Il t’en faut un nouveau.",
  TOKEN_EXPIRED: "Ce lien a expiré. Il t’en faut un nouveau.",
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou mot de passe incorrect.",
  USERNAME_TAKEN:
    "Ce pseudo est déjà pris. Essaies-en un autre, ou connecte-toi si c'est le tien.",
  USERNAME_INVALID:
    "Ton pseudo doit contenir 3 à 24 lettres sans accent, chiffres ou _.",
  INVALID_EMAIL: "Cette adresse e-mail n'est pas valide.",
  PASSWORD_TOO_SHORT: "Ton mot de passe doit contenir au moins 8 caractères.",
  PASSWORD_TOO_LONG: "Ton mot de passe doit contenir au plus 128 caractères.",
  EMAIL_ALREADY_VERIFIED: "Ton adresse e-mail est déjà vérifiée. Connecte-toi.",
  new_user_signup_disabled:
    "La création de compte par lien est désactivée. Contacte le support.",
  failed_to_create_user:
    "Impossible de créer ton compte pour le moment. Réessaie plus tard.",
  failed_to_create_session:
    "Connexion impossible pour le moment. Réessaie plus tard.",
  user_not_found: "Connexion impossible pour le moment. Réessaie plus tard.",
  EMAIL_NOT_VERIFIED:
    "Vérifie ton adresse e-mail pour continuer.",
};

/** Substrings in a raw message → French copy (fallback layer). */
const MESSAGE_HINTS: Array<{ match: RegExp; message: string }> = [
  {
    match: /expired/i,
    message: "Ce lien de connexion a expiré. Il t’en faut un nouveau.",
  },
  {
    match: /invalid|token/i,
    message:
      "Ce lien de connexion est invalide ou a déjà été utilisé. Il t’en faut un nouveau.",
  },
  {
    match: /too many|rate limit|429/i,
    message: "Trop de tentatives. Patiente une minute puis réessaie.",
  },
  {
    match: /email|smtp|send/i,
    message:
      "Impossible d'envoyer l'e-mail pour le moment. Réessaie dans un instant.",
  },
];

/** The link itself is dead, as opposed to the account or the server. */
export function isDeadLink(code: string | null): boolean {
  return code !== null && /^(INVALID|EXPIRED)_TOKEN$|^TOKEN_EXPIRED$/i.test(code);
}

export const GENERIC_AUTH_ERROR_MESSAGE =
  "Une erreur est survenue. Réessaie dans un instant.";

export interface AuthErrorLike {
  code?: string | null;
  message?: string | null;
  status?: number | null;
  /** With BANNED_USER: the end of it, as an ISO date. Absent: for ever. */
  until?: string | null;
  /** With BANNED_USER, after the right password: what the administrator wrote. */
  reason?: string | null;
}

/** The client throws when nobody answers: that becomes an error like the others. */
export async function answered<T extends { error: AuthErrorLike | null }>(
  request: Promise<T>,
): Promise<T | { error: AuthErrorLike; data?: undefined }> {
  try {
    return await request;
  } catch (error) {
    console.error("[auth]", error);
    return { error: { code: "NO_ANSWER" } };
  }
}

/** « 6 janvier 2027 à 10:00 ». Null: for ever, or nobody knows. */
export function disabledUntil(until: string | null | undefined): string | null {
  const end = new Date(until ?? "");
  return Number.isNaN(end.getTime()) ? null : new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" }).format(end);
}

function describeDisabled(until: string | null | undefined): string {
  const end = disabledUntil(until);
  const when = end ? ` jusqu’au ${end}` : "";
  return `Ton compte est désactivé${when}. Une question ? Écris à ${LEGAL.contact}.`;
}

/** Turn any auth error shape into safe, French copy. */
export function describeAuthError(error: unknown): string {
  if (!error) {
    return GENERIC_AUTH_ERROR_MESSAGE;
  }

  const shaped = error as AuthErrorLike;
  const code = typeof shaped.code === "string" ? shaped.code : null;

  if (code === "BANNED_USER") return describeDisabled(shaped.until);

  if (code && AUTH_ERROR_MESSAGES[code]) {
    return AUTH_ERROR_MESSAGES[code];
  }

  if (shaped.status === 429) {
    return "Trop de tentatives. Patiente une minute puis réessaie.";
  }

  const message = typeof shaped.message === "string" ? shaped.message : "";

  for (const hint of MESSAGE_HINTS) {
    if (hint.match.test(message)) {
      return hint.message;
    }
  }

  return GENERIC_AUTH_ERROR_MESSAGE;
}
