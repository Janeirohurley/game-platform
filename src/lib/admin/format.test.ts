import { describe, expect, test } from "bun:test";

import {
  agoText,
  chartTicks,
  compareText,
  dailySeries,
  dayKey,
  formatDate,
  formatDuration,
  greeting,
  groupMatches,
  isBanned,
  levelProgress,
  matchTitle,
  niceStep,
  startOfDay,
  stamp,
} from "./format";

// 23:30 on the 27th in Burundi.
const NOW = new Date("2026-12-27T21:30:00Z");

describe("days in Burundi", () => {
  test("a day starts at 22:00 UTC", () => {
    expect(startOfDay(0, NOW).toISOString()).toBe("2026-12-26T22:00:00.000Z");
    expect(startOfDay(6, NOW).toISOString()).toBe("2026-12-20T22:00:00.000Z");
    expect(dayKey(new Date("2026-12-27T22:00:00Z"))).toBe("2026-12-28");
  });
  test("« Bonjour » from 5 h to 17 h", () => {
    const at = (time: string) => greeting(new Date(`2026-12-27T${time}Z`));
    expect(at("02:59:00")).toBe("Bonsoir");
    expect(at("03:00:00")).toBe("Bonjour");
    expect(at("14:59:00")).toBe("Bonjour");
    expect(at("15:00:00")).toBe("Bonsoir");
  });
  test("the empty days stay, and the last one is today", () => {
    const series = dailySeries(new Map([["2026-12-27", 3]]), 7, NOW);
    expect(series.map((entry) => entry.count)).toEqual([0, 0, 0, 0, 0, 0, 3]);
    expect(series.at(-1)!.label).toBe("dim.");
    expect(dailySeries(new Map(), 30, NOW)).toHaveLength(30);
  });
  test("dates", () => {
    expect(formatDate(new Date("2026-12-27T07:12:00Z"), NOW)).toBe("27 déc., 09:12");
    expect(formatDate(new Date("2025-03-01T07:12:00Z"), NOW)).toBe("1 mars 2025, 09:12");
    expect(agoText(new Date("2026-12-27T20:37:00Z"), NOW)).toBe("il y a 53 min");
    expect(agoText(new Date("2026-12-26T20:37:00Z"), NOW)).toBe("hier");
  });
});

describe("comparison", () => {
  test("nothing before is not « +0 % »", () => {
    expect(compareText(37, 0, 7)).toBe("pas de comparaison");
  });
  test("33 against 21", () => {
    expect(compareText(33, 21, 7)).toBe("12 de plus que la semaine d’avant");
    expect(compareText(21, 33, 30)).toBe("12 de moins que les 30 jours d’avant");
    expect(compareText(5, 5, 7)).toBe("autant que la semaine d’avant");
  });
});

test("the lines of the chart are whole, without doubles, and reach the top", () => {
  expect(chartTicks(0)).toEqual([0, 1]);
  expect(chartTicks(1)).toEqual([0, 1]);
  expect(chartTicks(2)).toEqual([0, 1, 2]);
  expect(chartTicks(12)).toEqual([0, 4, 8, 12]);
  for (const max of [3, 7, 13, 37, 99, 1200, 45678]) {
    const ticks = chartTicks(max);
    expect(ticks.every(Number.isInteger)).toBe(true);
    expect(new Set(ticks).size).toBe(ticks.length);
    expect(ticks.at(-1)!).toBeGreaterThanOrEqual(max);
    expect(ticks.length).toBeLessThanOrEqual(5);
  }
});

test("355 XP is level 4, 55 on 100", () => {
  expect(levelProgress(4, 355)).toEqual({ done: 55, needed: 100, left: 45, next: 5 });
});

test("a ban which is over is not one", () => {
  expect(isBanned({ banned: true, banExpires: null }, NOW)).toBe(true);
  expect(isBanned({ banned: true, banExpires: new Date("2026-12-28") }, NOW)).toBe(true);
  expect(isBanned({ banned: true, banExpires: new Date("2026-12-26") }, NOW)).toBe(false);
  expect(isBanned({ banned: null, banExpires: null }, NOW)).toBe(false);
});

test("durations", () => {
  expect([0, 45, 190, 6000, 7200].map(formatDuration)).toEqual(["—", "45 s", "3 min", "1 h 40", "2 h"]);
});

test("one match per table, two or six players, the winner first", () => {
  const line = (roomId: string, outcome: "win" | "loss" | "draw", playerCount: number, id: number) => ({
    roomId, outcome, playerCount, id, gameId: "ludo", durationSeconds: 60 + id, playedAt: NOW,
  });
  const matches = groupMatches([
    line("a", "loss", 2, 1),
    line("a", "win", 2, 2),
    ...Array.from({ length: 6 }, (_, seat) => line("b", seat === 4 ? "win" : "loss", 6, seat)),
  ]);
  expect(matches.map((match) => [match.roomId, match.playerCount, match.players[0].id, match.seconds])).toEqual([
    ["a", 2, 2, 62],
    ["b", 6, 4, 65],
  ]);
});

test("the title of a match", () => {
  const title = (playerCount: number, ...players: [string, string][]) =>
    matchTitle({ playerCount, players: players.map(([name, outcome]) => ({ name, outcome })) });
  expect(title(2, ["Kevin", "win"], ["Aline", "loss"])).toBe("Kevin bat Aline");
  expect(title(4, ["Kevin", "win"], ["Aline", "loss"], ["Diane", "loss"], ["Léa", "loss"])).toBe("Kevin bat Aline et 2 autres");
  expect(title(2, ["Kevin", "draw"], ["Diane", "draw"])).toBe("Kevin et Diane, nulle");
  expect(title(2, ["Kevin", "loss"])).toBe("Kevin perd");
});

test("a date for a spreadsheet, at the time of Burundi", () => {
  expect(stamp(new Date("2026-12-31T22:05:00Z"))).toBe("2027-01-01 00:05");
});

test("the chart of the money counts in whole amounts, even for a result of 0", () => {
  expect([0, 1, 2, 3, 10, 1_000].map(niceStep)).toEqual([1, 1, 1, 1, 5, 500]);
});
