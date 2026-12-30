import { rank, score, type MatchSide, type Ranked, type Score } from "./rank";
import type { GameId } from "@/lib/games/registry";

export interface Player {
  username: string | null;
  name: string | null;
  avatarUrl: string | null;
  isPublic: boolean;
  isPlayer: boolean;
  /** The account is being deleted: never ranked, but a win against it still counts. */
  gone?: boolean;
}

/** Everything known about a period. Stays on the server: it holds the names of private players. */
export interface Period {
  at: number;
  players: Map<string, Player>;
  scores: Map<string, Score>;
  /** The same count stopped at midnight; null when there are no arrows. */
  before: Map<string, Score> | null;
}

/** One line, as the browser may read it. No account id, ever. */
export interface Row {
  rank: number;
  me: boolean;
  /** A private player: no name, no picture, no link for the others. */
  hidden: boolean;
  name: string | null;
  username: string | null;
  avatarUrl: string | null;
  wins: number;
  trophies: number;
  /** Places won or lost since midnight. */
  move: number | "new" | null;
}

export interface Board {
  at: number;
  podium: Row[];
  list: Row[];
  /** Ranked players below the list. */
  below: number;
  /** The reader's line when it is not in the list. */
  mine: Row | null;
  /** Trophies between the reader, on the podium, and the first. */
  behind: number;
  /** The reader is not ranked: the different people already met. */
  met: number;
}

export function buildPeriod(
  matches: MatchSide[],
  players: Map<string, Player>,
  { at, midnight }: { at: number; midnight: number | null },
): Period {
  const isPlayer = (id: string) => players.get(id)?.isPlayer ?? false;
  const count = (sides: MatchSide[]) => {
    const scores = score(sides, isPlayer);
    for (const [id, { gone }] of players) if (gone) scores.delete(id);
    return scores;
  };
  return {
    at,
    players,
    scores: count(matches),
    before:
      midnight === null
        ? null
        : count(matches.filter(({ playedAt }) => playedAt.getTime() < midnight)),
  };
}

/** What one reader sees. `listed` : lines after the podium. */
export function buildBoard(
  { at, players, scores, before }: Period,
  { game, listed, viewerId }: { game: GameId | null; listed: number; viewerId: string | null },
): Board {
  const ranking = rank(scores, game);
  const yesterday = before && new Map(rank(before, game).map(({ userId }, index) => [userId, index]));

  const toRow = ({ userId, wins, trophies }: Ranked, index: number): Row => {
    const player = players.get(userId);
    const me = userId === viewerId;
    const hidden = !player?.isPublic || !player.username;
    const old = yesterday?.get(userId);
    const shown = hidden && !me ? null : player;
    return {
      rank: index + 1,
      me,
      hidden,
      name: shown?.name ?? shown?.username ?? null,
      username: shown?.username ?? null,
      avatarUrl: shown?.avatarUrl ?? null,
      wins,
      trophies,
      move: !yesterday ? null : old === undefined ? "new" : old - index,
    };
  };

  const last = 3 + listed;
  const place = viewerId === null ? -1 : ranking.findIndex(({ userId }) => userId === viewerId);
  const inList = place >= 3 && place < last;
  return {
    at,
    podium: ranking.slice(0, 3).map(toRow),
    list: ranking.slice(3, last).map((entry, index) => toRow(entry, index + 3)),
    below: Math.max(0, ranking.length - last),
    mine: place < 0 || inList ? null : toRow(ranking[place], place),
    behind: place > 0 && place < 3 ? ranking[0].trophies - ranking[place].trophies : 0,
    met: (viewerId && scores.get(viewerId)?.opponents.size) || 0,
  };
}
