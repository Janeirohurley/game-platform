import type { GameId } from "@/lib/games/registry";
import { dayStart } from "./periods";
import { MIN_OPPONENTS, MIN_SECONDS, SAME_PERSON_PER_DAY, TROPHIES } from "./rules";

/** One player's side of a finished match. */
export interface MatchSide {
  roomId: string;
  userId: string;
  gameId: string;
  outcome: string;
  durationSeconds: number;
  leftEarly: boolean | null;
  opponentIds: string[];
  playedAt: Date;
}

interface Tally {
  trophies: number;
  /** Wins that gave trophies. */
  wins: number;
  played: number;
  /** When the last trophy came. */
  last: number;
}

export interface Score {
  /** The different people met in matches that count, won or lost. */
  opponents: Set<string>;
  games: Map<string, Tally>;
}

export interface Ranked extends Tally {
  userId: string;
}

/** The trophies of everybody. `isPlayer` : a real account, not a robot, not banned. */
export function score(matches: MatchSide[], isPlayer: (userId: string) => boolean): Map<string, Score> {
  const scores = new Map<string, Score>();
  /** Matches that gave trophies, for a player, an opponent and a day. */
  const met = new Map<string, number>();
  const inOrder = [...matches].sort(
    (a, b) => a.playedAt.getTime() - b.playedAt.getTime() || (a.roomId < b.roomId ? -1 : 1),
  );

  for (const match of inOrder) {
    if (match.durationSeconds < MIN_SECONDS || !isPlayer(match.userId)) continue;
    const people = [...new Set(match.opponentIds)].filter((id) => id !== match.userId && isPlayer(id));
    if (people.length === 0) continue;

    const mine = scores.get(match.userId) ?? { opponents: new Set<string>(), games: new Map<string, Tally>() };
    scores.set(match.userId, mine);
    for (const id of people) mine.opponents.add(id);

    const tally = mine.games.get(match.gameId) ?? { trophies: 0, wins: 0, played: 0, last: 0 };
    mine.games.set(match.gameId, tally);
    tally.played += 1;

    if (match.leftEarly || (match.outcome !== "win" && match.outcome !== "draw")) continue;

    const at = match.playedAt.getTime();
    const key = (id: string) => `${match.userId} ${id} ${dayStart(at)}`;
    const counting = people.filter((id) => (met.get(key(id)) ?? 0) < SAME_PERSON_PER_DAY);
    if (counting.length === 0) continue;
    for (const id of counting) met.set(key(id), (met.get(key(id)) ?? 0) + 1);

    if (match.outcome === "win") {
      tally.trophies += counting.length > 1 ? TROPHIES.bigWin : TROPHIES.win;
      tally.wins += 1;
    } else {
      tally.trophies += TROPHIES.draw;
    }
    tally.last = at;
  }
  return scores;
}

/** The ranking, first to last. A game only picks among the trophies already won. */
export function rank(scores: Map<string, Score>, game: GameId | null): Ranked[] {
  const ranked: Ranked[] = [];
  for (const [userId, { opponents, games }] of scores) {
    if (opponents.size < MIN_OPPONENTS) continue;
    const total: Ranked = { userId, trophies: 0, wins: 0, played: 0, last: 0 };
    for (const [id, tally] of games) {
      if (game && id !== game) continue;
      total.trophies += tally.trophies;
      total.wins += tally.wins;
      total.played += tally.played;
      total.last = Math.max(total.last, tally.last);
    }
    if (total.trophies > 0) ranked.push(total);
  }
  return ranked.sort(
    (a, b) =>
      b.trophies - a.trophies ||
      b.wins - a.wins ||
      a.played - b.played ||
      a.last - b.last ||
      (a.userId < b.userId ? -1 : 1),
  );
}
