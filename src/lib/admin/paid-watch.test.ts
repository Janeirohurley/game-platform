import { describe, expect, test } from "bun:test";

import { pairKey, watchMatches, type WatchedMatch } from "./paid-watch";

const NOTHING = { referral: new Set<string>(), network: new Set<string>() };
const HOUR = 3_600_000;

const match = (id: number, hours: number, winner: string, loser: string, seconds = 600): WatchedMatch => {
  const startedAt = new Date(Date.UTC(2026, 0, 1) + hours * HOUR);
  return {
    id: String(id),
    startedAt,
    endedAt: new Date(+startedAt + seconds * 1000),
    players: [
      { userId: winner, net: 100 },
      { userId: loser, net: -100 },
    ],
  };
};

/** One match each time, with who wins. */
const series = (winners: string, hours: number, seconds?: number) =>
  [...winners].map((winner, i) => match(i, i * hours, winner, winner === "a" ? "b" : "a", seconds));

describe("watchMatches", () => {
  test("nothing for four matches of the same two", () => {
    expect(watchMatches(series("abab", 1), NOTHING).size).toBe(0);
  });

  test("the same two, five times in 24 hours", () => {
    const found = watchMatches(series("ababa", 1), NOTHING);
    expect(found.size).toBe(5);
    expect(found.get("0")).toEqual(["Même duo, 5 fois"]);
  });

  test("not when the five take longer than 24 hours", () => {
    expect(watchMatches(series("ababa", 7), NOTHING).size).toBe(0);
  });

  test("the points always go the same way", () => {
    expect(watchMatches(series("aaaaa", 48), NOTHING).get("4")).toEqual(["Même gagnant, 5 fois sur 5"]);
    expect(watchMatches(series("aaaab", 48), NOTHING).size).toBe(0);
  });

  test("short matches again and again", () => {
    expect(watchMatches(series("ab", 48, 20), NOTHING).size).toBe(0);
    expect(watchMatches(series("aba", 48, 20), NOTHING).get("1")).toEqual(["Très courtes, 3 fois"]);
  });

  test("two accounts the site already links", () => {
    const linked = { ...NOTHING, referral: new Set([pairKey("b", "a")]) };
    expect(watchMatches(series("a", 1), linked).get("0")).toEqual(["Liés par le parrainage"]);
  });
});
