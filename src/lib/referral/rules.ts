/** Matches a friend must finish, each against another opponent. */
export const MATCHES_NEEDED = 3;

/** Why an opponent does not count; null when they do. */
export type OpponentBlock = "inviter" | "invited" | "bot" | "guest" | "banned" | null;

export interface FriendMatch {
  id: string;
  leftEarly: boolean;
  opponents: { id: string; name: string; block: OpponentBlock }[];
}

export type Refusal = "left" | "alone" | "same-player" | Exclude<OpponentBlock, null>;

export interface FriendProgress {
  counted: { matchId: string; opponent: string }[];
  refused: { matchId: string; opponent: string | null; reason: Refusal }[];
}

/**
 * Which matches count, oldest first: one opponent per match, never twice the
 * same one. Taking the first opponent found is not enough (X, then X or Y, is
 * two), so a match may hand its opponent over and take another one.
 */
export function friendProgress(matches: FriendMatch[]): FriendProgress {
  /** Opponent id → index of the match that uses them. */
  const taken = new Map<string, number>();
  const valid = matches.map((match) =>
    match.leftEarly ? [] : match.opponents.filter(({ block }) => block === null),
  );

  const place = (index: number, seen: Set<string>): boolean => {
    for (const { id } of valid[index]) {
      if (seen.has(id)) continue;
      seen.add(id);
      const user = taken.get(id);
      if (user === undefined || place(user, seen)) {
        taken.set(id, index);
        return true;
      }
    }
    return false;
  };

  const refused: FriendProgress["refused"] = [];
  let count = 0;
  matches.forEach((match, index) => {
    if (count === MATCHES_NEEDED) return;
    if (place(index, new Set())) {
      count++;
      return;
    }
    const opponent = valid[index][0] ?? match.opponents[0];
    refused.push({
      matchId: match.id,
      opponent: opponent?.name ?? null,
      reason: match.leftEarly ? "left" : !opponent ? "alone" : (opponent.block ?? "same-player"),
    });
  });

  const counted = [...taken]
    .sort(([, a], [, b]) => a - b)
    .map(([id, index]) => ({
      matchId: matches[index].id,
      opponent: valid[index].find((other) => other.id === id)!.name,
    }));

  return { counted, refused };
}
