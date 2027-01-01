import { ofName } from "@/lib/games/paid";
import type { Talk } from "@/lib/realtime/talk";

/** The sentences of the page « Jeux » of the administration. */

export type Way = "game" | Talk;

const THE: Record<Talk, string> = { chat: "Le chat", voice: "L’audio", video: "La vidéo" };
const CUT: Record<Talk, string> = { chat: "coupé", voice: "coupé", video: "coupée" };
const OPEN: Record<Talk, string> = { chat: "ouvert", voice: "ouvert", video: "ouverte" };
const TITLE: Record<Talk, string> = { chat: "Chat", voice: "Audio", video: "Vidéo" };

const s = (count: number) => (count > 1 ? "s" : "");

/** Always true: what the server confirmed, never what is being saved. */
export function gamesSummary(
  games: readonly { name: string; online: boolean; hidden: boolean }[],
  cut: readonly Talk[],
): string {
  const hidden = games.filter((game) => game.hidden);
  const online = games.filter((game) => game.online && !game.hidden).length;
  const first =
    hidden.length === games.length
      ? `Les ${games.length} jeux sont cachés. Personne ne peut jouer.`
      : hidden.length > 0
        ? `${online} ${online > 1 ? "jeux jouables" : "jeu jouable"} en ligne, ${hidden.length} caché${s(hidden.length)}\u00a0: ${hidden.map(({ name }) => name).join(", ")}.`
        : online === games.length
          ? `${games.length} jeux, tous jouables en ligne.`
          : `${games.length} jeux, ${online} jouable${s(online)} en ligne.`;
  return [first, ...cut.map((what) => `${TITLE[what]} ${CUT[what]} pour tous.`)].join(" ");
}

/** Under the name of a setting for all the games. */
export function spreadText(what: Talk, cut: boolean, open: number, games: number): string {
  if (cut) return `${CUT[what].charAt(0).toUpperCase()}${CUT[what].slice(1)} pour tous`;
  if (open === games) return "Partout";
  return open === 0 ? "Aucun jeu" : `${open} jeu${open > 1 ? "x" : ""} sur ${games}`;
}

export function savedText(way: Way, open: boolean, game: string | null): string {
  if (way === "game") return `${game} est ${open ? "de nouveau visible" : "caché"}.`;
  return `${THE[way]} est ${(open ? OPEN : CUT)[way]} ${game ? `pour ${game}` : "pour tous les jeux"}.`;
}

/** `was`: what it still is. */
export function failedText(way: Way, was: boolean, game: string | null): string {
  if (way === "game") return `${game}\u00a0: rien n’a changé, le jeu est toujours ${was ? "visible" : "caché"}.`;
  if (!game) return `${THE[way]} n’a pas changé.`;
  return `${THE[way]} ${ofName(game)} n’a pas changé, ${way === "video" ? "elle" : "il"} est toujours ${(was ? OPEN : CUT)[way]}.`;
}

export const heldText = (way: Talk) =>
  `${THE[way]} est ${CUT[way]} pour tous. Rouvre-${way === "video" ? "la" : "le"} d’abord en haut.`;
export const heldTitle = (way: Talk) => `${THE[way]} est ${CUT[way]} pour tous les jeux`;
