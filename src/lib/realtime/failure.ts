import { refusalText } from "@/lib/games/paid";

/**
 * What a player reads when the game server refuses, or does not answer. A
 * technical text (« Failed to fetch ») never gets to the screen: it goes to
 * the console.
 */

/** A sentence of ours, good to show as it is. */
export class PlainError extends Error {}

/** The refusals of the game server, by code. */
const REFUSALS: Record<number, string> = {
  // 414 and 420: 4014 and 4020, refused before the table exists (see REFUSED in server-games).
  414: "Ce jeu n’est pas disponible pour le moment.",
  522: "Cette table n’existe plus.",
  4009: "Tu es déjà à cette table, dans un autre onglet.",
  4010: "La partie a commencé. Tu peux la regarder.",
  4011: "La table est pleine. Quelqu’un a pris la dernière place. Tu peux regarder la partie.",
  4012: "Cette table est fermée.",
  4013: "Tu as quitté cette partie. Tu peux seulement la regarder.",
  4014: "Ce jeu n’est pas disponible pour le moment.",
};
/** No seat, but the match can be watched. */
const WATCH = [4010, 4011, 4013];

export type Failure =
  | { kind: "refused"; text: string; code: number; canWatch: boolean }
  /** The device has no network. */
  | { kind: "offline" }
  /** No answer, or one nobody knows. */
  | { kind: "silent" };

export function sortFailure(error: unknown, online = typeof navigator === "undefined" || navigator.onLine): Failure {
  const { code = 0, message } = (error ?? {}) as { code?: number; message?: string };
  // At a paid table, the message of the server is the reason itself.
  const text =
    error instanceof PlainError ? error.message : code === 4020 || code === 420 ? refusalText(message) : REFUSALS[code];
  if (text) return { kind: "refused", text, code, canWatch: WATCH.includes(code) };
  console.error("[table]", error);
  return { kind: online ? "silent" : "offline" };
}

/** The platform says « no session »: the sign-in card is the answer. */
export const isAuthRequiredError = (error: unknown): boolean =>
  error instanceof Error && error.message.includes("Connecte-toi");

/** « La table est pleine. Tu peux… »: the first sentence is the title. */
export function titleAndRest(text: string): [title: string, rest: string] {
  const [, title, rest] = /^(.+?)\.(?:\s+(.*))?$/.exec(text) ?? [null, text, ""];
  return [title, rest ?? ""];
}
