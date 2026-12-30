import { expect, test } from "bun:test";

import { buildBoard, buildPeriod, type Player } from "./board";
import { choiceHref, dayStart, rangeOf, readChoice, TIME_ZONE } from "./periods";
import { rank, score, type MatchSide } from "./rank";

const everyone = () => true;
const DAY = 86_400_000;
const NOON = Date.parse("2026-12-23T12:00:00+02:00");

let clock = 0;
function side(userId: string, opponentIds: string[], more: Partial<MatchSide> = {}): MatchSide {
  clock += 1;
  return {
    roomId: `r${clock}`,
    userId,
    gameId: "chess",
    outcome: "win",
    durationSeconds: 300,
    leftEarly: false,
    opponentIds,
    playedAt: new Date(NOON + clock * 1000),
    ...more,
  };
}
const later = (days: number) => ({ playedAt: new Date(NOON + days * DAY) });
const total = (matches: MatchSide[], who = "aline", isPlayer: (id: string) => boolean = everyone) =>
  [...(score(matches, isPlayer).get(who)?.games.values() ?? [])].reduce((sum, { trophies }) => sum + trophies, 0);

const example = () => [
  side("aline", ["kevin"]),
  side("aline", ["kevin"]),
  side("aline", ["kevin"]),
  side("aline", ["diane"]),
  side("aline", ["diane", "eric", "grace"], { gameId: "ludo" }),
  side("aline", ["eric"], { outcome: "loss" }),
];

test("the example of the rule: 14 trophies and 4 wins, 3 more the next day", () => {
  const [first] = rank(score(example(), everyone), null);
  expect(first).toMatchObject({ userId: "aline", trophies: 14, wins: 4, played: 6 });
  expect(total([...example(), side("aline", ["kevin"], later(1))])).toBe(17);
});

test("the limit with one person spans the games, and the games add up to the total", () => {
  const matches = [...example(), side("aline", ["diane"]), side("aline", ["grace"], { outcome: "draw" })];
  const scores = score(matches, everyone);
  const of = (game: "ludo" | "chess" | null) => rank(scores, game)[0].trophies;
  expect(of(null)).toBe(15); // Diane already gave twice: chess, then ludo.
  expect(of("ludo") + of("chess")).toBe(of(null));
});

test("a loss uses nothing of the limit", () => {
  const loss = { outcome: "loss" };
  expect(total([side("aline", ["kevin"], loss), side("aline", ["kevin"], loss), side("aline", ["kevin"])])).toBe(3);
});

test("robots, guests and banned players do not count", () => {
  const real = (id: string) => ["aline", "kevin"].includes(id);
  expect(total([side("aline", ["bot1", "bot2"])], "aline", real)).toBe(0);
  expect(total([side("aline", ["kevin", "bot1", "bot2"])], "aline", real)).toBe(3);
  expect(total([side("bot1", ["aline"])], "bot1", real)).toBe(0);
});

test("a match counts from 60 seconds", () => {
  expect(total([side("aline", ["kevin"], { durationSeconds: 59 })])).toBe(0);
  expect(total([side("aline", ["kevin"], { durationSeconds: 60 })])).toBe(3);
});

test("a draw gives 1, and nothing to who left before the end", () => {
  expect(total([side("aline", ["kevin"], { outcome: "draw" })])).toBe(1);
  expect(total([side("aline", ["kevin"], { outcome: "draw", leftEarly: true })])).toBe(0);
});

test("two different people are needed, whatever the game", () => {
  const one = [side("aline", ["kevin"], { gameId: "ludo" })];
  expect(rank(score(one, everyone), null)).toEqual([]);
  const two = [...one, side("aline", ["diane"], { outcome: "loss" })];
  expect(rank(score(two, everyone), "ludo")).toHaveLength(1);
  expect(rank(score(two, everyone), "chess")).toEqual([]); // No trophy there.
});

test("equal trophies: more wins, fewer matches, the earliest, then the account", () => {
  const win = (who: string, foe: string, more = {}) => side(who, [foe], { ...later(0), ...more });
  const draws = (who: string) => ["x", "y", "z"].map((foe) => win(who, foe, { outcome: "draw" }));
  const matches = [
    ...draws("fewer-wins"),
    win("b-same", "x"), win("b-same", "y", { outcome: "loss" }),
    win("a-same", "x"), win("a-same", "y", { outcome: "loss" }),
    win("late", "x", { playedAt: new Date(NOON + 5000) }), win("late", "y", { outcome: "loss" }),
    win("many", "x"), win("many", "y", { outcome: "loss" }), win("many", "z", { outcome: "loss" }),
  ];
  expect(rank(score(matches, everyone), null).map(({ userId }) => userId)).toEqual([
    "a-same", "b-same", "late", "many", "fewer-wins",
  ]);
});

test("day, week and month change at midnight in Burundi", () => {
  const sunday = Date.parse("2026-12-27T21:59:59Z"); // 23:59 in Burundi
  const monday = Date.parse("2026-12-27T22:00:00Z"); // 00:00 in Burundi
  expect(rangeOf("semaine", sunday).end).toBe(monday);
  expect(rangeOf("semaine", monday)).toEqual({ start: monday, end: monday + 7 * DAY });
  expect(rangeOf("jour", sunday).end).toBe(monday);
  expect(rangeOf("jour", monday).start).toBe(monday);

  const january = Date.parse("2026-12-31T22:00:00Z");
  expect(rangeOf("mois", january - 1).end).toBe(january);
  expect(rangeOf("mois", january).start).toBe(january);

  const hour = new Intl.DateTimeFormat("fr", { timeZone: TIME_ZONE, hour: "numeric", hourCycle: "h23" });
  for (const at of [sunday, Date.parse("2026-07-01T10:00:00Z")]) expect(hour.format(dayStart(at))).toBe("00 h");
});

test("an unknown address opens this week", () => {
  const week = { period: "semaine", game: null, current: true, ...rangeOf("semaine", NOON) } as const;
  for (const params of [
    {}, { periode: "an" }, { jeu: "poker" }, { date: "hier" }, { date: "2026-02-31" }, { date: "0001-01-01" },
    { date: "2026-12-24" }, { periode: "jour", jeu: "poker" }, { periode: ["jour", "mois"] }, { jeu: ["ludo"] },
  ]) expect(readChoice(params, NOON)).toMatchObject(week);

  expect(readChoice({ periode: "mois", jeu: "ludo", date: "2026-11-05" }, NOON)).toMatchObject({
    period: "mois", game: "ludo", current: false, start: Date.parse("2026-10-31T22:00:00Z"),
  });
  expect(readChoice({ date: "2026-12-21" }, NOON).current).toBe(true);
  expect(choiceHref({ period: "semaine", game: null })).toBe("/leaderboard");
  expect(choiceHref({ period: "jour", game: "ludo", date: NOON, more: 2 })).toBe(
    "/leaderboard?periode=jour&jeu=ludo&date=2026-12-23&plus=2",
  );
});

const person = (name: string, more: Partial<Player> = {}): Player => ({
  username: name, name, avatarUrl: `/${name}.svg`, isPublic: true, isPlayer: true, ...more,
});

test("a private player keeps the place, and only they read their name", () => {
  const players = new Map([
    ["id-aline", person("Aline")],
    ["id-secret", person("Secret", { isPublic: false })],
    ["id-kevin", person("Kevin")],
  ]);
  const matches = [side("id-secret", ["id-aline", "id-kevin"]), side("id-aline", ["id-kevin", "id-secret"], { outcome: "draw" })];
  const period = buildPeriod(matches, players, { at: NOON, midnight: null });

  const seen = buildBoard(period, { game: null, listed: 7, viewerId: "id-aline" });
  expect(seen.podium[0]).toMatchObject({ rank: 1, hidden: true, name: null, trophies: 5 });
  expect(JSON.stringify(seen)).not.toMatch(/secret|id-/i);
  expect(seen).toMatchObject({ behind: 4, mine: { rank: 2, me: true } });

  const own = buildBoard(period, { game: null, listed: 7, viewerId: "id-secret" });
  expect(own.podium[0]).toMatchObject({ me: true, hidden: true, name: "Secret" });
});

test("a banned player disappears and the places close up", () => {
  const names = ["a", "b", "c", "d"];
  const matches = names.flatMap((name, index) =>
    names.filter((foe) => foe !== name).map((foe) => side(name, [foe], { outcome: index < 2 ? "win" : "draw" })),
  );
  const players = new Map(names.map((name) => [name, person(name, { isPlayer: name !== "a" })]));
  const { podium } = buildBoard(buildPeriod(matches, players, { at: NOON, midnight: null }), { game: null, listed: 7, viewerId: null });
  expect(podium.map(({ rank: place, name }) => [place, name])).toEqual([[1, "b"], [2, "c"], [3, "d"]]);
});

test("arrows compare with midnight, and the reader is written once", () => {
  const names = ["a", "b", "c", "d", "e"];
  const players = new Map(names.map((name) => [name, person(name)]));
  const midnight = dayStart(NOON);
  const old = (index: number) => ({ playedAt: new Date(midnight - DAY / 2 + index) });
  const matches = [
    side("a", ["x", "y"], old(1)), side("b", ["x", "y"], { ...old(2), outcome: "draw" }),
    side("c", ["x", "y"], { ...old(3), outcome: "draw" }), side("d", ["x", "y"], { ...old(4), outcome: "draw" }),
    side("d", ["x", "y"], { outcome: "win" }), side("e", ["x", "y"], { outcome: "draw" }),
  ];
  for (const name of ["x", "y"]) players.set(name, person(name));
  const period = buildPeriod(matches, players, { at: NOON, midnight });
  const all = (listed: number) => buildBoard(period, { game: null, listed, viewerId: "e" });
  const { podium, list, mine } = all(7);
  expect([...podium, ...list].map(({ name, move }) => [name, move])).toEqual([
    ["d", 3], ["a", -1], ["b", -1], ["c", -1], ["e", "new"],
  ]);
  expect(mine).toBeNull();
  expect(all(1)).toMatchObject({ below: 1, mine: { rank: 5, me: true } });
});
