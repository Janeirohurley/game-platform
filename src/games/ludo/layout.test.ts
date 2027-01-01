import { describe, expect, test } from "bun:test";

import { DIE_OVER, headsOf, layoutOf, type Rect } from "./layout";

/** On a computer: nobody plays yet, somebody else does, the longest choices. */
const TURNS = [[-1, 0, 130], [0, 100, 0], [1, 290, 0], [5, 290, 0]] as const;
const SCREENS = [
  [320, 568], [360, 640], [360, 740], [390, 844], [412, 915], [430, 932], [600, 960], [768, 1024],
  [568, 320], [667, 375], [740, 360], [844, 390], [932, 430],
  [1024, 768], [1100, 700], [1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1300],
  // With the chat open.
  [360, 400], [390, 460], [540, 390], [724, 760], [1140, 880],
] as const;
const COUNTS = [2, 3, 4, 5, 6, 7, 8];

/** Every zone that somebody reads or touches. */
const zonesOf = (args: Parameters<typeof layoutOf>[0]) => {
  const at = layoutOf(args);
  const zones: [string, Rect][] = [
    ["plateau", at.board],
    ...(at.kind === "desk" ? [] : [["tour", at.panel] as [string, Rect]]),
    ...(at.bar ? [["micro", at.bar] as [string, Rect]] : []),
    ...(at.foot ? [["bas", at.foot] as [string, Rect]] : []),
    ["boutons", at.buttons[0]],
    ...(at.buttons[1] ? [["boutons à droite", at.buttons[1]] as [string, Rect]] : []),
    ...(at.pot ? [["cagnotte", at.pot] as [string, Rect]] : []),
    ...at.seats.map((seat, index): [string, Rect] => [
      `joueur ${index}`,
      // On a computer, who plays has the whole turn in their card.
      at.kind === "desk" && index === args.speaker ? { ...seat, h: Math.max(seat.full, at.panel.h) } : { ...seat, h: seat.full },
    ]),
  ];
  return { at, zones };
};

describe("the places around the board", () => {
  test("nothing overlaps and nothing leaves the screen, from 2 to 8 players", () => {
    const wrong: string[] = [];
    let screens = 0;
    for (const [width, height] of SCREENS) {
      for (const playerCount of COUNTS) {
        for (const jail of [true, false]) {
          for (const pot of [true, false]) {
            for (const [speaker, turnHigh, bottom] of TURNS) for (const turns of [0, 1, 3]) {
              screens += 1;
              const [left, right] = width < 350 ? [3, 3] : [3, 4];
              const { at, zones } = zonesOf({ width, height, playerCount, jail, pot, turns, left, right, speaker, turnHigh, bar: turns === 1, bottom: width >= 900 ? bottom : 0 });
              const name = `${width}x${height} à ${playerCount}${jail ? " cachots" : ""}${pot ? " cagnotte" : ""}`;
              expect(at.seats).toHaveLength(playerCount);
              if (at.kind === "desk" && height >= 700 && at.seats[speaker]) {
                // Nothing of the turn is cut.
                expect(at.panel.h).toBeGreaterThanOrEqual(at.seats[speaker].full + turnHigh - 0.01);
              }
              if (at.u < 7) wrong.push(`${name} : plateau minuscule ${at.u.toFixed(1)}`);
              zones.forEach(([one, a], i) => {
                if (a.x < -0.01 || a.y < -0.01 || a.x + a.w > width + 0.01 || a.y + a.h > height + 0.01) {
                  wrong.push(`${name} : ${one} dehors`);
                }
                for (const [two, b] of zones.slice(i + 1)) {
                  const overX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
                  const overY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
                  if (overX > 0.01 && overY > 0.01) wrong.push(`${name} : ${one} sur ${two}`);
                }
              });
            }
          }
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(screens).toBe(SCREENS.length * COUNTS.length * 48);
  });

  test("the numbers of the drawings", () => {
    const row = (width: number, height: number, playerCount: number) => {
      const { board, seats, u } = layoutOf({ width, height, playerCount, jail: true });
      const [{ shape, w, h, face, room }] = seats;
      return [Math.round(board.w), Math.round(board.h), +u.toFixed(2), shape, Math.round(w), h, face, room && Math.round(room.w), room?.h];
    };
    expect(row(360, 740, 4)).toEqual([356, 328, 21.98, "wide", 174, 58, 46, 174, 42]);
    expect(row(320, 568, 4)).toEqual([316, 291, 19.51, "side", 154, 46, 36, 60, 46]);
    expect(row(320, 568, 2)).toEqual([316, 291, 19.51, "side", 312, 46, 36, 60, 46]);
    expect(row(844, 390, 4)).toEqual([414, 382, 25.58, "tall", 104, 92, 52, 104, 46]);
  });

  test("the die of who plays stays in their card, and can be read", () => {
    for (const [width, height] of SCREENS) {
      for (const playerCount of COUNTS) {
        for (const jail of [true, false]) {
          for (const { shape, face, w, cell, room, die } of layoutOf({ width, height, playerCount, jail }).seats) {
            if (!die) continue;
            expect(die.size).toBeGreaterThanOrEqual(20);
            const inside = w - (shape === "side" && room ? cell : 0);
            if (shape === "tall") expect(face + 6 + die.size - DIE_OVER).toBeLessThanOrEqual(inside);
            else if (die.after) expect(face + 24 + die.size).toBeLessThanOrEqual(inside);
          }
        }
      }
    }
  });

  test("a phone hides the cells from five players, and keeps its board large", () => {
    for (const [width, height] of [[360, 740], [844, 390]] as const) {
      for (const playerCount of COUNTS) {
        const { seats } = layoutOf({ width, height, playerCount, jail: true });
        expect(seats.every(({ room }) => (room !== null) === playerCount <= 4)).toBe(true);
      }
    }
    expect(Math.round(layoutOf({ width: 360, height: 740, playerCount: 8, jail: true }).board.w)).toBe(356);
    expect(layoutOf({ width: 1280, height: 720, playerCount: 8, jail: true }).seats[0].room).not.toBeNull();
  });

  test("a card is never smaller than a finger on a usual phone", () => {
    for (const [width, height] of [[360, 740], [390, 844], [844, 390], [320, 568]] as const) {
      for (const playerCount of COUNTS) {
        for (const { w, full } of layoutOf({ width, height, playerCount, jail: true }).seats) {
          expect(w).toBeGreaterThanOrEqual(44);
          expect(full).toBeGreaterThanOrEqual(width === 320 && playerCount > 4 ? 36 : 44);
        }
      }
    }
  });
});

test("the heads stay inside their cell", () => {
  for (const [w, h] of [[174, 42], [56, 44], [104, 46], [224, 46], [84, 56]]) {
    for (const total of [1, 4, 5, 12, 28]) {
      const { heads, bars } = headsOf({ x: 0, y: 0, w, h }, total);
      expect(heads.length).toBeLessThanOrEqual(total);
      for (const { x, size } of heads) {
        // The pawn takes 63 % of its picture.
        expect(x + size * 0.185).toBeGreaterThanOrEqual(0);
        expect(x + size * 0.815).toBeLessThanOrEqual(w);
      }
      expect(bars.length).toBeGreaterThanOrEqual(2);
    }
  }
});
