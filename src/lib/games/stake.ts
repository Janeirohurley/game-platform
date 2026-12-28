/**
 * The stake of a table: what each player puts in, and how the pot is shared.
 * Chosen by whoever opens the table. Mirrored by the game server
 * (`server-games/src/stakes/stake.ts`), which has the last word.
 */
export interface Stake {
  /** Tokens per player, 0 for a game without a stake. */
  amount: number;
  /** Percentages for the first, the second… They add up to 100. */
  split: number[];
}

export const NO_STAKE: Stake = { amount: 0, split: [100] };
export const MIN_STAKE = 10;
export const MAX_STAKE = 100_000;

export const isAmount = (value: unknown): value is number =>
  Number.isInteger(value) &&
  Number(value) >= MIN_STAKE &&
  Number(value) <= MAX_STAKE;

/** The first always wins something, and no useless zero closes the list. */
export function isSplit(value: unknown, players: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length >= 1 &&
    value.length <= players &&
    value.every((part) => Number.isInteger(part) && part >= 0) &&
    value[0] > 0 &&
    value[value.length - 1] > 0 &&
    value.reduce((sum, part) => sum + part, 0) === 100
  );
}

/** Whatever was remembered, made playable at a table of that size. */
export function cleanStake(raw: unknown, players: number): Stake {
  const { amount, split } = (raw ?? {}) as Partial<Stake>;
  return isAmount(amount)
    ? { amount, split: isSplit(split, players) ? split : [100] }
    : NO_STAKE;
}

/** What a player says yes to: the server refuses when it has changed since. */
export const termsOf = ({ amount, split }: Stake) =>
  `${amount}:${split.join(",")}`;

/**
 * Shares a pot between ranked players, in the order given.
 *
 * Players on the same place share what their places are worth. When fewer
 * players finish than there are shares, the shares left are spread in
 * proportion: the whole pot always goes to someone.
 */
export function sharePot(
  pot: number,
  split: readonly number[],
  places: readonly number[],
): number[] {
  const worth = (place: number, tied: number) =>
    split.slice(place - 1, place - 1 + tied).reduce((a, b) => a + b, 0);
  const tiedAt = (place: number) => places.filter((p) => p === place).length;
  const total = [...new Set(places)].reduce(
    (sum, place) => sum + worth(place, tiedAt(place)),
    0,
  );
  if (total === 0) return places.map(() => 0);

  const shares = places.map((place) =>
    Math.floor((pot * worth(place, tiedAt(place))) / (tiedAt(place) * total)),
  );
  // The units lost in rounding go to the best placed.
  let rest = pot - shares.reduce((a, b) => a + b, 0);
  const best = places
    .map((_, index) => index)
    .filter((index) => shares[index] > 0 || worth(places[index], 1) > 0)
    .sort((a, b) => places[a] - places[b]);
  for (let i = 0; rest > 0; i = (i + 1) % best.length, rest--) {
    shares[best[i]]++;
  }
  return shares;
}

export const ordinal = (place: number) => (place === 1 ? "1er" : `${place}e`);

export const tokens = (amount: number) =>
  `${amount.toLocaleString("fr-FR")} jeton${amount > 1 ? "s" : ""}`;

/** « 1er : 70 % · 2e : 30 % ». */
export const splitText = (split: readonly number[]) =>
  split.length === 1
    ? "Le premier prend tout"
    : split
        .map((part, index) => ({ part, place: index + 1 }))
        .filter(({ part }) => part > 0)
        .map(({ part, place }) => `${ordinal(place)} : ${part} %`)
        .join(" · ");
