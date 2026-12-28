import { expect, test } from "bun:test";

import { walk } from "./track";

test("walk visits every cell once, one step at a time", () => {
  expect(walk([[0, 0], [2, 0], [2, 1], [0, 1]])).toEqual([
    [0, 0], [1, 0], [2, 0], [2, 1], [1, 1], [0, 1],
  ]);
});
