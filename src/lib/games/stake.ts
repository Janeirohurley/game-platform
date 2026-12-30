/**
 * What a table is played for: the entry of each player, and how the pot is
 * shared. Chosen by whoever opens the table. Mirrored by the game server
 * (`server-games/src/stakes/stake.ts`), which has the last word.
 */
export interface Stake {
  /** Points per player, 0 for a free game. */
  amount: number;
  /** Percentages for the first, the second… They add up to 100. */
  split: number[];
}

export const NO_STAKE: Stake = { amount: 0, split: [100] };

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

/** The gaps offered between two winners who follow each other, in percent. */
const GAPS = [0, 2, 5, 10, 20, 30];

/** Those that leave something to the last of these winners. */
export const gapsFor = (winners: number) =>
  GAPS.filter((gap) => (gap * winners * (winners - 1)) / 2 + winners <= 100);

/**
 * The pot shared by itself: each winner gets `gap` more than the next one. The
 * percents lost in rounding go to the first ones, one each.
 */
export function autoSplit(winners: number, gap: number): number[] {
  const spare = 100 - (gap * winners * (winners - 1)) / 2;
  return Array.from(
    { length: winners },
    (_, index) =>
      Math.floor(spare / winners) +
      gap * (winners - 1 - index) +
      (index < spare % winners ? 1 : 0),
  );
}

/** The gap a sharing was computed with, undefined when it was not. */
export const gapOf = (split: readonly number[]) =>
  split.length < 2
    ? undefined
    : gapsFor(split.length).find(
        (gap) => autoSplit(split.length, gap).join() === split.join(),
      );

/** The same gap, or the widest one that this number of winners allows. */
export const autoSplitNear = (winners: number, gap: number) =>
  autoSplit(winners, gapsFor(winners).findLast((known) => known <= gap) ?? 0);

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

/** « 1er : 70 % · 2e : 30 % ». */
export const splitText = (split: readonly number[]) =>
  split.length === 1
    ? "Le premier prend tout"
    : split
        .map((part, index) => ({ part, place: index + 1 }))
        .filter(({ part }) => part > 0)
        .map(({ part, place }) => `${ordinal(place)} : ${part} %`)
        .join(" · ");
