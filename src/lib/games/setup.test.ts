import { expect, test } from "bun:test";

import { BOT_DIFFICULTIES, BOT_DIFFICULTY_LABELS } from "@/games/ludo/bot/types";
import { COLOR_LABELS } from "@/games/ludo/data/boardTheme";
import { LUDO_PALETTE } from "@/games/ludo/data/track";
import { FALL_DELAYS_MS } from "@/games/tetris/engine/constants";
import { getGameById, type GameEntry } from "@/lib/games/registry";
import {
  allowedValues,
  cleanChoices,
  hasSetup,
  seatViews,
  toLaunch,
  deviceWay,
  waysOf,
  type WayId,
} from "@/lib/games/setup";
import { LUDO_VARIANTS } from "@/games/ludo/data/track";
import { openGame, variantName, variantOf } from "@/lib/games/registry";
import { LUDO_TURN_DURATION_OPTIONS } from "@/lib/realtime/types";

const game = (id: string) => getGameById(id)!;
const way = (entry: GameEntry, id: WayId) =>
  waysOf(entry).find((item) => item.id === id)!;
const table = (entry: GameEntry, id: WayId, saved: unknown = {}) => {
  const choices = cleanChoices(
    entry,
    JSON.stringify({ way: id, ways: { [id]: saved } }),
  ).ways[id]!;
  return {
    choices,
    seats: seatViews(entry, way(entry, id), choices),
    launch: toLaunch(way(entry, id), choices),
  };
};

const dominos: GameEntry = {
  id: "dominos",
  slug: "dominos",
  title: "Dominos",
  description: "",
  category: "Board",
  minPlayers: 2,
  maxPlayers: 4,
  status: "live",
  playableOnline: true,
  localModes: ["shared"],
};

test("each game offers the ways it can really play", () => {
  const labels = (id: string) => waysOf(game(id)).map(({ label }) => label);

  expect(labels("ludo")).toEqual(["En ligne", "Même écran", "Ordinateur"]);
  expect(labels("chess")).toEqual(["En ligne", "Même écran", "Ordinateur"]);
  expect(labels("checkers")).toEqual(["En ligne", "Même écran", "Ordinateur"]);
  expect(labels("rally")).toEqual(["En ligne", "Ordinateur"]);
  expect(labels("tetris")).toEqual(["En ligne", "Seul"]);
});

test("without the server, each game says how to play", () => {
  const way = (id: string) => deviceWay(game(id));
  expect(way("ludo")).toEqual({ id: "solo", label: "Jouer contre l’ordinateur" });
  expect(way("tetris")).toEqual({ id: "solo", label: "Jouer seul" });
  expect(way("checkers")).toEqual({ id: "solo", label: "Jouer contre l’ordinateur" });
  expect(deviceWay({ ...game("checkers"), localModes: ["shared"] })).toEqual({ id: "shared", label: "Jouer sur le même écran" });
  expect(deviceWay({ ...game("ludo"), localModes: undefined })).toBeNull();
});

test("the registry offers exactly what the games accept", () => {
  const { setup } = game("ludo");
  expect(setup?.seats?.map(({ name }) => name)).toEqual(
    LUDO_PALETTE.map((color) => COLOR_LABELS[color]),
  );
  expect(setup?.seatLevel?.values).toEqual(
    BOT_DIFFICULTIES.map((value) => ({
      value,
      label: BOT_DIFFICULTY_LABELS[value],
    })),
  );
  expect(setup?.online?.find(({ id }) => id === "turnDurationMs")?.values).toEqual([
    ...LUDO_TURN_DURATION_OPTIONS,
  ]);
  expect(variantOf("ludo")?.values.map(({ value }) => String(value))).toEqual(
    Object.keys(LUDO_VARIANTS),
  );
  expect(variantName("ludo", "kinyinya")).toBe("Ludo local (Kinyinya)");
  expect([variantName("ludo", "classic"), variantName("ludo"), variantName("chess", "x")]).toEqual([
    null, null, null,
  ]);
  expect(game("tetris").setup?.solo?.options?.[1].values).toHaveLength(
    FALL_DELAYS_MS.length,
  );
});

test("impossible or unreadable memories are ignored", () => {
  expect(cleanChoices(game("ludo"), "{oops").way).toBe("online");
  expect(cleanChoices(dominos, '{"way":"solo"}').way).toBe("online");

  const { choices } = table(game("tetris"), "solo", {
    options: { startLines: 99, startLevel: "6", other: 1 },
  });
  expect(choices.options).toEqual({ startLines: 0, startLevel: 1 });
});

test("online computers always leave a seat for you", () => {
  const ludo = game("ludo");
  const { choices, seats, launch } = table(ludo, "online", {
    options: { players: 3, bots: 5, turnDurationMs: 0 },
  });
  const online = way(ludo, "online");
  const bots = online.options.find(({ id }) => id === "bots")!;

  expect(choices.options).toEqual({ variant: "classic", hints: "oui", players: 3, bots: 2, turnDurationMs: 0 });
  expect(launch).toEqual({
    way: "online",
    players: 3,
    bots: 2,
    options: { turnDurationMs: 0, variant: "classic", hints: "oui" },
    seats: [],
  });
  expect(allowedValues(bots, online, choices)).toHaveLength(3);
  expect(seats.map(({ kind }) => kind)).toEqual(["you", "computer", "computer"]);
});

test("local seats keep names and levels, the first one is always yours", () => {
  const { seats, launch } = table(game("ludo"), "shared", {
    options: { players: 3 },
    seats: [{ level: "hard" }, { name: "Awa", level: null }, { level: "easy" }],
  });

  expect(seats.map(({ name, detail }) => [name, detail])).toEqual([
    ["Toi", "Jaune"],
    ["Awa", "Rouge"],
    ["Ordinateur", "Facile"],
  ]);
  expect(launch.seats).toHaveLength(3);
  expect(
    table(game("ludo"), "solo").seats.slice(1).map(({ detail }) => detail),
  ).toEqual(["Normal", "Normal", "Normal"]);
});

test("you sit first even when you play second", () => {
  const { seats } = table(game("chess"), "solo", { options: { color: 1 } });
  expect(seats.map(({ index, name, detail }) => [index, name, detail])).toEqual([
    [1, "Toi", "Noirs"],
    [0, "Ordinateur", "Club"],
  ]);
});

test("a new game needs only its registry entry", () => {
  expect(waysOf(dominos).map(({ id, counts }) => [id, counts])).toEqual([
    ["online", [2, 3, 4]],
    ["shared", [2, 3, 4]],
  ]);
  expect(table(dominos, "shared").seats).toHaveLength(4);
  expect(hasSetup(dominos)).toBe(true);
  expect(
    hasSetup({ ...dominos, maxPlayers: 2, playableOnline: false }),
  ).toBe(false);
});

test("a closed type of Ludo cannot be prepared, even remembered", () => {
  const ludo = game("ludo");
  const local = openGame(ludo, ["variant:ludo:classic"]);
  const raw = JSON.stringify({ way: "solo", ways: { solo: { options: { variant: "classic" } } } });
  for (const { options } of Object.values(cleanChoices(local, raw).ways)) expect(options.variant).toBe("kinyinya");
  expect(cleanChoices(openGame(ludo, ["variant:ludo:kinyinya"]), null).ways.online?.options.variant).toBe("classic");
  expect(openGame(ludo, [])).toEqual(ludo);
});
