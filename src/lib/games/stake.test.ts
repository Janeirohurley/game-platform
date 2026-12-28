import { expect, test } from "bun:test";

import { cleanStake, isSplit, NO_STAKE, sharePot, splitText } from "./stake";

test("the first takes everything, or the pot follows the percentages", () => {
  expect(sharePot(400, [100], [2, 1, 2, 2])).toEqual([0, 400, 0, 0]);
  expect(sharePot(400, [50, 30, 20], [1, 2, 3, 4])).toEqual([200, 120, 80, 0]);
  expect(sharePot(500, [60, 0, 40], [1, 2, 3])).toEqual([300, 0, 200]);
});

test("a tie shares what its places are worth", () => {
  expect(sharePot(300, [100], [1, 1, 1])).toEqual([100, 100, 100]);
  expect(sharePot(400, [50, 30, 20], [1, 2, 2])).toEqual([200, 100, 100]);
});

test("missing finishers leave nothing behind", () => {
  expect(sharePot(300, [50, 30, 20], [1])).toEqual([300]);
  expect(sharePot(240, [50, 30, 20], [1, 2])).toEqual([150, 90]);
});

test("not a unit is made or lost, whatever the rounding", () => {
  for (let pot = 1; pot < 400; pot++) {
    for (const places of [[1], [1, 2], [1, 1, 1], [1, 2, 2, 4], [3, 1, 2]]) {
      for (const split of [[100], [70, 30], [50, 30, 20], [34, 33, 33]]) {
        const shares = sharePot(pot, split, places);
        expect(shares.reduce((a, b) => a + b, 0)).toBe(pot);
        expect(shares.every((share) => share >= 0)).toBe(true);
      }
    }
  }
});

test("only whole percentages adding up to 100, no longer than the table", () => {
  expect(isSplit([70, 30], 2)).toBe(true);
  for (const wrong of [[70, 20], [0, 100], [100, 0], [50.5, 49.5], [120, -20], [], "x"]) {
    expect(isSplit(wrong, 4)).toBe(false);
  }
  expect(isSplit([50, 30, 20], 2)).toBe(false);
  expect(cleanStake({ amount: 50, split: [50, 30, 20] }, 2)).toEqual({
    amount: 50,
    split: [100],
  });
  expect(cleanStake({ amount: 3 }, 4)).toEqual(NO_STAKE);
  expect(splitText([60, 0, 40])).toBe("1er : 60 % · 3e : 40 %");
});
