import { describe, expect, test } from "bun:test";

import { cleanEntry, gainsOf, money, readAmount } from "./paid";

describe("paid matches on the screens", () => {
  test("shows the gains the site will really pay", () => {
    expect(gainsOf({ amount: 100, split: [100] }, 3, 0)).toEqual([300]);
    expect(gainsOf({ amount: 33, split: [70, 30] }, 3, 0)).toEqual([70, 29]);
    expect(gainsOf({ amount: 100, split: [100] }, 3, 500)).toEqual([285]);
  });

  test("reads a price typed by hand, and nothing else", () => {
    expect(readAmount(" 100\u00a0000 ")).toBe(100_000);
    for (const text of ["", "10,5", "-10", "1e3", "abc"]) {
      expect(readAmount(text)).toBeNaN();
    }
  });

  test("forgets a sharing that pays every player", () => {
    const entry = { amount: 50, unit: "points", split: [70, 30] };
    expect(cleanEntry(entry, 3)?.split).toEqual([70, 30]);
    expect(cleanEntry(entry, 2)?.split).toEqual([100]);
    // Remembered from the old tokens: a free table.
    expect(cleanEntry({ amount: 50, split: [100] }, 2)).toBeNull();
    expect(cleanEntry({ amount: 50, split: [100], unit: "tokens" }, 2)).toBeNull();
  });

  test("writes amounts in French", () => {
    expect(money(100_000)).toBe("100\u00a0000\u00a0points");
    expect(money(1)).toBe("1\u00a0point");
  });
});

test("fewer players: an automatic split is worked out again", () => {
  const entry = { amount: 100, unit: "points", split: [44, 33, 23] };
  expect(cleanEntry(entry, 4)?.split).toEqual([44, 33, 23]);
  expect(cleanEntry(entry, 3)?.split).toEqual([55, 45]);
  expect(cleanEntry(entry, 2)?.split).toEqual([100]);
  expect(cleanEntry({ ...entry, split: [60, 25, 15] }, 3)?.split).toEqual([100]);
});
