import { describe, expect, test } from "bun:test";

import { turnMessage, type TurnFacts } from "./labels";
import { choicesOf } from "./moves";
import { angleOf, placesOf, positionsOf, spotOf, turned, turnsFor, walkBetween } from "./pieces";
import { standingsOf } from "./standings";
import { LUDO_PALETTE } from "./data/track";
import type { LudoColor, Player } from "./types/game";

const COLORS: LudoColor[] = ["yellow", "red", "blue", "green", "orange", "purple"];
const table = (...positions: number[][]): Player[] =>
  positions.map((list, seat) => ({
    id: `p${seat}`,
    name: ["Toi", "Aline", "Kevin", "Diane"][seat],
    color: COLORS[seat],
    isActive: false,
    pieces: list.map((position, index) => ({
      id: `p${seat}:${index}`,
      playerId: `p${seat}`,
      position,
      isSelected: false,
      canMove: false,
    })),
  }));
const labels = (players: Player[], dice: number) =>
  choicesOf(players, players[0], dice, players.length).map(
    ({ number, label, victims }) => [number, label, ...victims.map(({ name }) => name)].join(" "),
  );

describe("choices, on the positions of the drawings", () => {
  test("take, or move on (screen 4)", () => {
    const players = table([19, 33, -1, -1], [9, 31, -1, -1], [4, -1, -1, 50], [-1, 22, -1, 12]);
    expect(labels(players, 3)).toEqual(["1 Prendre Aline", "2 Avancer"]);
  });
  test("arrive, lane, move on (screen 6)", () => {
    const players = table([55, 49, 57, 20], [34, -1, 57, 12], [10, -1, -1, 30], [-1, 53, 57, 8]);
    expect(labels(players, 2)).toEqual(["1 Arriver", "2 Couloir", "4 Avancer"]);
  });
  test("nothing to play (screen 5)", () => {
    expect(labels(table([-1, -1, -1, -1], [5, -1, -1, 40]), 4)).toEqual([]);
  });
});

describe("where the pawns stand", () => {
  test("cells and bases of the pictures", () => {
    const near = ({ x, z }: { x: number; z: number }) => [+x.toFixed(3), +z.toFixed(3)];
    expect(near(spotOf(-1, "yellow", 2, 4))).toEqual([-3.46, -5.54]);
    expect(near(spotOf(19, "yellow", 0, 4))).toEqual([3, -1]);
    expect(near(spotOf(-1, "yellow", 2, 5))).toEqual([3.334, -5.775]);
    expect(near(spotOf(20, "yellow", 0, 5))).toEqual([5.577, 2.065]);
    expect(near(spotOf(57, "yellow", 0, 4))).toEqual([0, 0]);
  });
});

describe("the board in front of each player", () => {
  test("whoever reads has their base at the bottom right, the others follow", () => {
    for (let count = 2; count <= 8; count++) {
      const still = placesOf(count, 0);
      for (let seat = 0; seat < count; seat++) {
        const turns = turnsFor(seat, count);
        const places = placesOf(count, turns);
        expect(places[seat]).toBe("bd");
        expect(new Set(places).size).toBe(count);

        const angle = angleOf(turns, count);
        const base = turned(spotOf(-1, LUDO_PALETTE[seat], 0, count), angle);
        expect(base.x).toBeGreaterThan(0);
        expect(base.z).toBeGreaterThan(0);
        // A pawn turns with the base of its card: same place, same corner.
        const other = (seat + 1) % count;
        const from = still.indexOf(places[other]);
        if (from >= 0) {
          const centre = (color: LudoColor) =>
            [0, 1, 2, 3]
              .map((index) => spotOf(-1, color, index, count))
              .reduce((sum, { x, z }) => ({ x: sum.x + x / 4, z: sum.z + z / 4 }), { x: 0, z: 0 });
          const now = turned(centre(LUDO_PALETTE[other]), angle);
          const then = centre(LUDO_PALETTE[from]);
          expect(now.x).toBeCloseTo(then.x, 6);
          expect(now.z).toBeCloseTo(then.z, 6);
        }
      }
    }
  });
  test("someone watching sees it as before", () => {
    expect(turnsFor(undefined, 4)).toBe(0);
    expect(placesOf(4, 0)).toEqual(["hg", "hd", "bd", "bg"]);
    expect(placesOf(5, 0)).toEqual(["hd", "d", "bd", "bg", "g"]);
  });
});

describe("the move between two states", () => {
  const before = positionsOf(table([10, -1, -1, -1], [3, -1, -1, -1]));
  test("walks cell by cell, then sends the captured one back", () => {
    expect(walkBetween(before, table([13, -1, -1, -1], [-1, -1, -1, -1]))).toEqual({
      player: "p0",
      piece: "p0:0",
      from: 10,
      path: [11, 12, 13],
      taken: ["p1:0"],
      six: false,
    });
    expect(walkBetween(before, table([10, 0, -1, -1], [3, -1, -1, -1]))?.path).toEqual([0]);
  });
  test("anything else is shown at once", () => {
    expect(walkBetween(before, table([20, -1, -1, -1], [3, -1, -1, -1]))).toBeNull();
    expect(walkBetween(before, table([12, -1, -1, -1], [5, -1, -1, -1]))).toBeNull();
    expect(walkBetween(before, table([-1, -1, -1, -1], [-1, -1, -1, -1]))).toBeNull();
    expect(walkBetween({}, table([1, -1, -1, -1]))).toBeNull();
  });
});

test("the same way made gives the same rank; the server's places come first", () => {
  const players = table([12, 30, -1, -1], [5, -1, -1, 40], [18, 22, -1, -1], [-1, -1, 9, 33]);
  const ranks = (places?: Record<string, number>) =>
    standingsOf(players, 4, places).map(({ player, rank, percent }) => `${rank} ${player.name} ${percent}`);
  expect(ranks()).toEqual(["1 Aline 20", "2 Toi 18", "2 Kevin 18", "2 Diane 18"]);
  expect(ranks({ p3: 1, p0: 2 })[0]).toBe("1 Diane 18");
});

test("the messages of the turn", () => {
  const say = (facts: Partial<TurnFacts>) => {
    const { name, title, text } = turnMessage({
      who: "mine",
      name: "Toi",
      color: "yellow",
      watching: false,
      rolling: false,
      dice: null,
      choices: 0,
      nothing: false,
      forced: false,
      moving: false,
      leaving: false,
      news: null,
      ...facts,
    });
    return [name, title, text].filter(Boolean).join(" / ");
  };
  const aline = { mine: false, name: "Aline", color: "red" } as const;
  const news = { victims: [aline], finished: false, six: true };

  expect(say({})).toBe("À toi de jouer / Appuie, ou garde appuyé pour secouer");
  expect(say({ invalid: true })).toBe("Lancer invalide / Le dé est resté penché. Relance");
  expect(say({ invalid: true, passes: true })).toBe("Lancer invalide / Cinq fois de suite : le tour passe");
  expect(say({ who: "shared", color: "red" })).toBe("Au rouge de jouer / Appuie, ou garde appuyé pour secouer");
  expect(say({ who: "shared", color: "orange" })).toBe("À l’orange de jouer / Appuie, ou garde appuyé pour secouer");
  expect(say({ dice: 6, choices: 4 })).toBe("Tu as fait 6 / Choisis un pion");
  expect(say({ dice: 3, choices: 1 })).toBe("Tu as fait 3 / Joue ce pion");
  expect(say({ dice: 4, nothing: true })).toBe("Tu as fait 4 / Aucun pion ne peut bouger");
  expect(say({ dice: 4, moving: true })).toBe("Tu as fait 4 / Ton pion avance");
  expect(say({ dice: 6, moving: true, leaving: true })).toBe("Tu as fait 6 / Ton pion sort");
  expect(say({ news })).toBe("Bien joué ! / Le pion d’Aline repart. Rejoue");
  expect(say({ news: { ...news, victims: [] } })).toBe("Rejoue ! / Un 6 donne un autre tour");
  expect(say({ who: "theirs", name: "Kevin", news: { ...news, victims: [{ ...aline, mine: true }] } })).toBe(
    "Kevin / a pris ton pion / Il repart de ta base",
  );
  expect(say({ who: "theirs", name: "Kevin", dice: 5 })).toBe("Kevin / a fait 5 / C’est bientôt à toi");
});
