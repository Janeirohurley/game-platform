/** Every number of the leaderboard. The calculation and the rule window both read them here. */
export const TROPHIES = {
  /** A win with one opponent who counts. */
  win: 3,
  /** A win with two opponents who count, or more. */
  bigWin: 5,
  draw: 1,
} as const;

/** Matches that give trophies with the same person, in one day. */
export const SAME_PERSON_PER_DAY = 2;
/** Different people to play against in the period before being ranked. */
export const MIN_OPPONENTS = 2;
/** A shorter match does not count. */
export const MIN_SECONDS = 60;
