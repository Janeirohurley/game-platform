import { gainsOf, isPaid, type PaidRules, type PaidStake } from "@/lib/games/paid";
import { getGameById, GAMES, isGamePlayableOnline, type GameEntry } from "@/lib/games/registry";
import { COUNTRY_CODES } from "@/lib/profile/places";
import { freeSeats, seatsToTakeOver } from "@/lib/realtime/quick-play";
import type { RoomListing } from "@/lib/realtime/types";
import { inRange, PRICE_RANGES, TIME_RANGES } from "./ranges";

/** « Parties » : every match worth showing, its filters and its order. */

export type Group = "rejoindre" | "regarder";
export type Money = "gratuit" | "points";

export interface Party {
  id: string;
  room: RoomListing;
  game: GameEntry;
  group: Group;
  /** Seats free before the start. */
  free: number;
  /** Seats left behind in a match under way. */
  left: number;
  started: boolean;
  /** Where its elapsed time starts from. */
  since: number;
  /** Null: paid, but the prices are hidden while the paid matches are closed. */
  money: Money | null;
  price: number;
  /** What each paid place wins at a full table. */
  gains: number[];
  country: string;
}

/** The entry of a paid table; null for a free one. */
export function entryOf({ metadata }: RoomListing): PaidStake | null {
  if (!metadata) return null;
  const stake = {
    amount: metadata.stake ?? 0,
    split: metadata.split ?? [100],
    unit: metadata.unit ?? "",
  };
  return isPaid(stake) ? stake : null;
}

/** Null for what nobody can join nor watch: finished, closed, or deserted. */
export function toParty(room: RoomListing): Party | null {
  const meta = room.metadata;
  const game = getGameById(meta?.gameId ?? "");
  if (!meta || !game || !isGamePlayableOnline(game.slug) || meta.players <= 0) return null;
  const started = meta.phase === "playing";
  if (!started && meta.phase !== "waiting" && meta.phase !== "ready") return null;

  const free = freeSeats(room) ?? 0;
  const left = seatsToTakeOver(meta);
  const price = meta.stake ?? 0;
  const opened = meta.openedAt ?? 0;
  return {
    id: room.roomId,
    room,
    game,
    group: free > 0 || left > 0 ? "rejoindre" : "regarder",
    free,
    left,
    started,
    since: (started && meta.startedAt) || opened,
    money: entryOf(room) ? "points" : meta.unit ? null : "gratuit",
    price,
    gains:
      price > 0
        ? gainsOf({ amount: price, split: meta.split ?? [100] }, meta.targetPlayers, meta.rakeBps ?? 0)
        : [],
    country: meta.hostCountry ?? "",
  };
}

export const partiesOf = (rooms: readonly RoomListing[]): Party[] =>
  rooms.map(toParty).filter((party) => party !== null);

/* Filters ------------------------------------------------------------------ */

export const SORTS = [
  { id: "libres", label: "Bientôt pleines d’abord" },
  { id: "recent", label: "Les plus récentes" },
  { id: "ancien", label: "Les plus longues" },
  { id: "gain", label: "Le plus à gagner" },
] as const;
export type Sort = (typeof SORTS)[number]["id"];

/** Kept in the address under these names; empty: no choice. */
export interface Filters {
  voir: "" | Group;
  jeu: string;
  monnaie: "" | Money;
  prix: string;
  pays: string;
  temps: string;
  tri: Sort;
}
export type FilterKey = Exclude<keyof Filters, "tri">;

export const NO_FILTERS: Filters = {
  voir: "", jeu: "", monnaie: "", prix: "", pays: "", temps: "", tri: "libres",
};

/** An unknown value is ignored, never an error. */
export function readFilters(params: { get(name: string): string | null }): Filters {
  const one = <T extends string>(name: string, values: readonly T[]): T | "" =>
    values.find((value) => value === params.get(name)) ?? "";
  const ids = (list: readonly { id: string }[]) => list.map(({ id }) => id);
  const monnaie = one("monnaie", ["gratuit", "points"]);
  return {
    voir: one("voir", ["rejoindre", "regarder"]),
    jeu: one("jeu", GAMES.filter(({ slug }) => isGamePlayableOnline(slug)).map(({ slug }) => slug)),
    monnaie,
    prix: monnaie === "points" ? one("prix", ids(PRICE_RANGES)) : "",
    pays: one("pays", COUNTRY_CODES),
    temps: one("temps", ids(TIME_RANGES)),
    tri: one("tri", SORTS.map(({ id }) => id)) || "libres",
  };
}

/** `/parties?jeu=ludo`, without what is not chosen. */
export function partiesHref(filters: Partial<Filters>): string {
  const query = new URLSearchParams(
    Object.entries(filters).filter(([key, value]) => value && !(key === "tri" && value === "libres")),
  ).toString();
  return `/parties${query && `?${query}`}`;
}

/** A price only makes sense for points: another money forgets it. */
export const withFilter = <K extends keyof Filters>(filters: Filters, key: K, value: Filters[K]): Filters => ({
  ...filters,
  [key]: value,
  ...(key === "monnaie" && { prix: "" }),
});

export const minutesOf = (party: Party, now: number) =>
  Math.max(0, Math.floor((now - party.since) / 60_000));

const matches = (party: Party, filters: Filters, now: number) =>
  (!filters.voir || party.group === filters.voir) &&
  (!filters.jeu || party.game.slug === filters.jeu) &&
  (!filters.monnaie || party.money === filters.monnaie) &&
  (!filters.prix || inRange(party.price, filters.prix, PRICE_RANGES)) &&
  (!filters.pays || party.country === filters.pays) &&
  (!filters.temps || inRange(minutesOf(party, now), filters.temps, TIME_RANGES));

export const filterParties = (parties: readonly Party[], filters: Filters, now: number) =>
  parties.filter((party) => matches(party, filters, now));

/** How many matches one would see after that choice. */
export const countWith = <K extends keyof Filters>(
  parties: readonly Party[], filters: Filters, now: number, key: K, value: Filters[K],
) => filterParties(parties, withFilter(filters, key, value), now).length;

const MONEY_ORDER: Record<string, number> = { points: 0, gratuit: 1 };
/** One seat left behind comes after one free seat, before two. */
const seatsLeft = ({ free, left }: Party) => free || left + 0.5;

export function sortParties(parties: readonly Party[], tri: Sort): Party[] {
  const orders: Record<Sort, (a: Party, b: Party) => number> = {
    libres: (a, b) => seatsLeft(a) - seatsLeft(b) || a.since - b.since,
    recent: (a, b) => b.since - a.since,
    ancien: (a, b) => a.since - b.since,
    gain: (a, b) =>
      (MONEY_ORDER[a.money ?? ""] ?? 2) - (MONEY_ORDER[b.money ?? ""] ?? 2) ||
      (b.gains[0] ?? 0) - (a.gains[0] ?? 0) ||
      b.since - a.since,
  };
  return [...parties].sort((a, b) => {
    if (a.group !== b.group) return a.group === "rejoindre" ? -1 : 1;
    // « Bientôt pleines » says nothing of a full table.
    const order = a.group === "regarder" && tri === "libres" ? "recent" : tri;
    return orders[order](a, b) || a.id.localeCompare(b.id);
  });
}

/** The cards already shown keep their place; the new ones wait at the end. */
export function keepOrder(sorted: readonly Party[], shown: readonly string[]): Party[] {
  const rank = new Map(shown.map((id, index) => [id, index]));
  const place = ({ id }: Party) => rank.get(id) ?? shown.length;
  return [...sorted].sort(
    (a, b) => (a.group === b.group ? place(a) - place(b) : a.group === "rejoindre" ? -1 : 1),
  );
}

/* Opening a table with the same choices ------------------------------------- */

/** « Prépare ta partie », on the game and the money of the filters. */
export function prepareHref({ jeu, monnaie, prix }: Pick<Filters, "jeu" | "monnaie" | "prix">): string {
  const query = new URLSearchParams({ mode: "online", ...(monnaie && { monnaie }), ...(prix && { prix }) });
  return `/games/${jeu || GAMES[0].slug}/prepare?${query}`;
}

/** The price to start from: a ready-made one of that band, else its edge. Null: none fits. */
export function priceFor(prix: string, { quick, min, max }: PaidRules): number | null {
  const range = PRICE_RANGES.find(({ id }) => id === prix);
  if (!range) return null;
  const ready = quick.filter((price) => price >= range.from && price <= range.to);
  if (ready.length > 0) return Math.max(...ready);
  const edge = range.to === Infinity ? range.from : range.to;
  const price = Math.min(max, Math.max(min, edge));
  return price >= range.from && price <= range.to ? price : null;
}
