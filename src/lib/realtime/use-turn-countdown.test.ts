import { expect, test } from "bun:test";

import { secondsLeft } from "./use-turn-countdown";

test("a fresh turn has all its time", () => {
  expect(secondsLeft(0, 30_000)).toBe(30);
});

test("a started second still counts", () => {
  expect(secondsLeft(100, 30_000)).toBe(30);
  expect(secondsLeft(1_000, 30_000)).toBe(29);
});

test("never below zero, never above the limit", () => {
  expect(secondsLeft(40_000, 30_000)).toBe(0);
  expect(secondsLeft(-1_000, 30_000)).toBe(30);
});
