/**
 * « À regarder »: paid matches an administrator should look at. The site only
 * shows them. It accuses nobody and blocks nobody. Pure, tested.
 */

/** Every number of « À regarder » is here. */
export const WATCH = {
  /** How far back the habits of two players are read. */
  days: 30,
  /** The same two players, this many paid matches within `duoHours`. */
  duoMatches: 5,
  duoHours: 24,
  /** The points go to the same one of the two, at least `oneWayShare` of the time. */
  oneWayMatches: 5,
  oneWayShare: 0.9,
  /** Matches over at once, this many times with the same person. */
  shortSeconds: 60,
  shortMatches: 3,
};

export interface WatchedMatch {
  id: string;
  startedAt: Date;
  endedAt: Date;
  /** Who paid and played to the end or left; `net` is what they won or lost. */
  players: { userId: string; net: number }[];
}

export const pairKey = (a: string, b: string) => [a, b].sort().join(" ");

/** The reasons by match: « Même duo, 6 fois ». */
export function watchMatches(
  matches: WatchedMatch[],
  /** Pairs already known on the site, by `pairKey`. */
  known: { referral: Set<string>; network: Set<string> },
): Map<string, string[]> {
  const reasons = new Map<string, Set<string>>();
  const flag = (match: WatchedMatch, reason: string) =>
    reasons.set(match.id, (reasons.get(match.id) ?? new Set()).add(reason));

  const duos = new Map<string, WatchedMatch[]>();
  for (const match of [...matches].sort((a, b) => +a.startedAt - +b.startedAt)) {
    match.players.forEach(({ userId }, index) => {
      for (const other of match.players.slice(index + 1)) {
        const key = pairKey(userId, other.userId);
        duos.set(key, [...(duos.get(key) ?? []), match]);
      }
    });
  }

  for (const [key, played] of duos) {
    const window = WATCH.duoHours * 3_600_000;
    for (const match of played) {
      if (known.referral.has(key)) flag(match, "Liés par le parrainage");
      if (known.network.has(key)) flag(match, "Même connexion");
      // The busiest period of 24 hours this match belongs to.
      const most = Math.max(
        ...played.map((first) => {
          const inside = played.filter(
            ({ startedAt }) => startedAt >= first.startedAt && +startedAt - +first.startedAt < window,
          );
          return inside.includes(match) ? inside.length : 0;
        }),
      );
      if (most >= WATCH.duoMatches) flag(match, `Même duo, ${most} fois`);
    }

    const [one, two] = key.split(" ");
    const netOf = (match: WatchedMatch, id: string) =>
      match.players.find(({ userId }) => userId === id)!.net;
    const moved = played.filter((match) => netOf(match, one) * netOf(match, two) < 0);
    if (moved.length >= WATCH.oneWayMatches) {
      const won = moved.filter((match) => netOf(match, one) > 0);
      const lost = moved.filter((match) => !won.includes(match));
      const usual = won.length > lost.length ? won : lost;
      if (usual.length / moved.length >= WATCH.oneWayShare) {
        for (const match of usual) {
          flag(match, `Même gagnant, ${usual.length} fois sur ${moved.length}`);
        }
      }
    }

    const short = played.filter(
      ({ startedAt, endedAt }) => +endedAt - +startedAt < WATCH.shortSeconds * 1000,
    );
    if (short.length >= WATCH.shortMatches) {
      for (const match of short) flag(match, `Très courtes, ${short.length} fois`);
    }
  }
  return new Map([...reasons].map(([id, found]) => [id, [...found]]));
}
