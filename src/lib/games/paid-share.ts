/**
 * How the pot of a paid match is shared. The site alone computes it, in whole
 * points. (Matches staked all at once, before them, keep `sharePot`, in ./stake.)
 */

/** The part of the site, rounded down, taken before anything is shared. */
export const siteShare = (pot: number, rakeBps: number) =>
  Math.floor((pot * rakeBps) / 10_000);

/**
 * What each ranked player gets, in the order given. Players on the same place
 * add up what their places are worth and split it. Every share is rounded
 * down; what is left, and the shares nobody is there to receive, go to the
 * first.
 */
export function sharePaidPot(
  pot: number,
  split: readonly number[],
  places: readonly number[],
): number[] {
  const best = Math.min(...places);
  const shares = places.map((place) => {
    const tied = places.filter((other) => other === place).length;
    const ahead = places.filter((other) => other < place).length;
    const worth = split
      .slice(ahead, ahead + tied)
      .reduce((sum, part) => sum + part, 0);
    return Math.floor((pot * worth) / (100 * tied));
  });
  const firsts = places.flatMap((place, index) => (place === best ? [index] : []));
  const left = pot - shares.reduce((sum, share) => sum + share, 0);
  firsts.forEach((index, rank) => {
    shares[index] +=
      Math.floor(left / firsts.length) + (rank < left % firsts.length ? 1 : 0);
  });
  return shares;
}

/** Always one player more than there are paid places. */
export const splitFits = (split: readonly number[], players: number) =>
  players > split.length;
