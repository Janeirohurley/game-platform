import { describe, expect, it } from "bun:test";

import {
  ACHIEVEMENT_RULES,
  applyProgression,
  nextGameStatsValues,
  nextProfileValues,
  ratingChange,
  replayStreaks,
  type ParticipantResult,
} from "./progression";

const ZERO = {
  level: 1,
  xp: 0,
  rating: 1200,
  gamesPlayed: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  currentStreak: 0,
  bestStreak: 0,
  totalPlaySeconds: 0,
};
const result = (outcome: ParticipantResult["outcome"], gameId = "chess") =>
  applyProgression({ userId: "a", gameId, outcome, durationSeconds: 60, playerCount: 2 });

describe("streaks", () => {
  it("never takes a run of defeats for a best streak", () => {
    let profile = { ...ZERO, bestStreak: 2 };
    let stats = { ...ZERO, bestStreak: 1 };
    for (let i = 0; i < 6; i++) {
      profile = nextProfileValues(profile, result("loss"));
      stats = { ...ZERO, ...nextGameStatsValues(stats, result("loss")) };
    }
    expect(profile).toMatchObject({ currentStreak: -6, bestStreak: 2 });
    expect(stats).toMatchObject({ currentStreak: -6, bestStreak: 1 });
  });

  it("counts the streak of the profile over every game", () => {
    let profile = ZERO;
    for (const game of ["ludo", "chess", "rally"]) {
      profile = nextProfileValues(profile, result("win", game));
    }
    expect(profile).toMatchObject({ currentStreak: 3, bestStreak: 3 });
  });

  it("replays a history", () => {
    expect(replayStreaks(["win", "win", "draw", "win", "loss", "loss", "loss", "loss"])).toEqual({
      currentStreak: -4,
      bestStreak: 3,
    });
    expect(replayStreaks([])).toEqual({ currentStreak: 0, bestStreak: 0 });
  });
});

describe("achievements", () => {
  const won = (gameId: string, total: number, inGame: number, currentStreak = 1) =>
    Object.entries(ACHIEVEMENT_RULES)
      .filter(([, rule]) =>
        rule({
          deltas: result("win", gameId),
          profile: { gamesPlayed: total, currentStreak },
          gameStats: { gamesPlayed: inGame },
        }),
      )
      .map(([code]) => code);

  it("reads the total of the profile, except for Ludo and Dames", () => {
    expect(won("chess", 10, 2)).toEqual(["first-win", "ten-matches"]);
    expect(won("chess", 100, 2)).toContain("hundred-matches");
    expect(won("chess", 9, 2, 3)).toEqual(["first-win", "streak-3"]);
    expect(won("ludo", 60, 24)).not.toContain("ludo-25");
    expect(won("ludo", 60, 25)).toContain("ludo-25");
    expect(won("chess", 60, 25)).not.toContain("checkers-25");
  });
});

describe("ratingChange", () => {
  const change = (ratingBefore: number, ratingAfter: number, outcome = "loss" as const) =>
    ratingChange({ outcome, playerCount: 2, ratingBefore, ratingAfter });

  it("is what the rating really moved by", () => {
    expect(change(1200, 1184)).toBe(-16);
    expect(change(105, 100)).toBe(-5);
  });

  it("corrects the oldest rows, where it was doubled", () => {
    expect(change(1216, 1184)).toBe(-16);
  });

  it("is nothing on a row that was never rated", () => {
    expect(change(0, 0)).toBe(0);
  });
});
