import { gameName, getGameById, type GameId } from "@/lib/games/registry";
import { TIME_ZONE, type Choice, type Period } from "./periods";
import { MIN_SECONDS } from "./rules";

const format = (at: number, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: TIME_ZONE, ...options }).format(at);
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** « dimanche 27 décembre » */
function dayText(at: number, month: "long" | "short" | null): string {
  const day = format(at, { day: "numeric" });
  return [format(at, { weekday: "long" }), day === "1" ? "1er" : day, month && format(at, { month })]
    .filter(Boolean)
    .join(" ");
}

/** « Du lundi 21 au dimanche 27 décembre » */
export function rangeText({ period, start, end }: Choice, now: number, short = false): string {
  if (period === "mois") return capital(format(start, { month: "long", year: "numeric" }));

  const last = end - 1;
  const year = (at: number) => format(at, { year: "numeric" });
  const suffix = year(last) === year(now) || year(start) === year(now) ? "" : ` ${year(last)}`;
  if (period === "jour") return capital(dayText(start, "long")) + suffix;

  const month = short ? "short" : "long";
  const sameMonth = format(start, { month: "long" }) === format(last, { month: "long" });
  return `Du ${dayText(start, sameMonth ? null : month)} au ${dayText(last, month)}${suffix}`;
}

/** What follows the date on a large screen. */
export function stateText({ period, end, current }: Choice, now: number, at: number): string {
  if (!current) return { jour: "journée finie", semaine: "semaine finie", mois: "mois fini" }[period];
  if (period === "jour") return "jusqu’à minuit";
  if (period === "mois") return `jusqu’au ${format(end - 1, { day: "numeric" })} à minuit`;
  const minutes = Math.floor((now - at) / 60_000);
  return minutes < 1 ? "à jour à l’instant" : `à jour il y a ${minutes} min`;
}

export const PERIOD_NAMES: Record<Period, string> = { jour: "Aujourd’hui", semaine: "Semaine", mois: "Mois" };

export function previousText({ period, start }: Choice): string {
  if (period === "jour") return "Voir hier";
  if (period === "semaine") return "Voir la semaine dernière";
  return `Voir ${format(start - 1, { month: "long" })}`;
}

export const BACK_TEXT: Record<Period, string> = {
  jour: "Revenir à aujourd’hui",
  semaine: "Revenir à cette semaine",
  mois: "Revenir à ce mois-ci",
};

export function nobodyText({ period, current }: Choice): string {
  const when = { jour: "aujourd’hui", semaine: "cette semaine", mois: "ce mois-ci" };
  const then = { jour: "ce jour-là", semaine: "cette semaine-là", mois: "ce mois-là" };
  return `Personne ${(current ? when : then)[period]}`;
}

/** The French words around the name of a game. */
const WORDS: Partial<Record<GameId, { of: string; play: string }>> = {
  ludo: { of: "de Ludo", play: "Jouer au Ludo" },
  chess: { of: "d’échecs", play: "Jouer aux échecs" },
  checkers: { of: "de dames", play: "Jouer aux dames" },
  tetris: { of: "de Tetris", play: "Jouer à Tetris" },
  rally: { of: "de Rally", play: "Jouer au Rally" },
  ikibuguzo: { of: "d’ikibuguzo", play: "Jouer à l’ikibuguzo" },
};
export const nameOf = (game: GameId) => gameName(getGameById(game)!);
export const matchOf = (game: GameId | null) => (game ? `partie ${WORDS[game]?.of ?? `de ${nameOf(game)}`}` : "partie");
export const playText = (game: GameId | null) => (game ? (WORDS[game]?.play ?? "Jouer") : "Trouver une partie");

export const playHref = (game: GameId | null) =>
  game ? `/games/${getGameById(game)!.slug}/prepare?mode=online` : "/community#tables";

/** « d’une minute », « de 90 secondes » */
export const SHORTEST = MIN_SECONDS === 60 ? "d’une minute" : `de ${MIN_SECONDS} secondes`;
