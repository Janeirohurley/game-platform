import { expect, test } from "bun:test";

import { sharePaidPot, siteShare, splitFits } from "./paid-share";

test("rounds down, and what is left goes to the first", () => {
  expect(sharePaidPot(300, [100], [1, 2, 3])).toEqual([300, 0, 0]);
  expect(sharePaidPot(300, [70, 30], [1, 2, 3])).toEqual([210, 90, 0]);
  expect(sharePaidPot(99, [70, 30], [1, 2])).toEqual([70, 29]);
  expect(sharePaidPot(600, [50, 30, 20], [1, 2, 3, 4, 5, 6])).toEqual([
    300, 180, 120, 0, 0, 0,
  ]);
});

test("a share nobody can receive goes to the first", () => {
  expect(sharePaidPot(300, [70, 30], [1])).toEqual([300]);
  expect(sharePaidPot(400, [50, 30, 20], [1, 2])).toEqual([280, 120]);
});

test("the same place adds the shares up and splits them", () => {
  expect(sharePaidPot(300, [70, 30], [1, 1, 3])).toEqual([150, 150, 0]);
  expect(sharePaidPot(400, [50, 30, 20], [1, 2, 2, 4])).toEqual([200, 100, 100, 0]);
  expect(sharePaidPot(99, [70, 30], [1, 1])).toEqual([50, 49]);
});

test("the whole pot is always shared", () => {
  for (let pot = 20; pot < 400; pot += 7) {
    for (const places of [[1], [1, 2, 3], [1, 1, 3], [1, 2, 2, 2], [2, 2]]) {
      const shares = sharePaidPot(pot, [50, 30, 20], places);
      expect(shares.reduce((a, b) => a + b, 0)).toBe(pot);
    }
  }
});

test("the part of the site is rounded down", () => {
  expect(siteShare(300, 500)).toBe(15);
  expect(siteShare(99, 500)).toBe(4);
  expect(siteShare(300, 0)).toBe(0);
});

test("one player more than there are paid places", () => {
  expect(splitFits([100], 2)).toBe(true);
  expect(splitFits([70, 30], 2)).toBe(false);
});
