import { afterEach, expect, test } from "bun:test";

import { readPause, setPause } from "./site-pause";
import { pauseIn, readClosedRules, refuseClosed, setRule } from "./site-rules";

const HOUR = 3_600_000;

afterEach(async () => {
  await setPause(null);
  for (const rule of await readClosedRules()) await setRule(rule, true);
});

test("the pause holds one date, and leaves the other rules alone", async () => {
  await setRule("game:ludo", false);
  await setPause(new Date(Date.now() + HOUR));
  const later = new Date(Date.now() + 2 * HOUR);
  await setPause(later);
  expect(await readPause()).toEqual(later);
  expect((await readClosedRules()).length).toBe(2);
  await setPause(null);
  expect(await readPause()).toBeNull();
  expect(await readClosedRules()).toEqual(["game:ludo"]);
});

test("nobody asks for money during the pause", async () => {
  await setPause(new Date(Date.now() + HOUR));
  expect(refuseClosed("deposit:system")).rejects.toMatchObject({ details: { closed: true } });
});

test("a past date, a wrong one or one too far is refused", async () => {
  for (const date of [new Date(Date.now() - 1), new Date("x"), new Date(Date.now() + 400 * 24 * HOUR)]) {
    expect(setPause(date)).rejects.toMatchObject({ code: "validation" });
  }
});

test("the site opens by itself at the date", () => {
  const until = new Date("2027-01-02T16:00:00Z");
  const closed = ["chat", `pause:${until.toISOString()}`];
  expect(pauseIn(closed, until.getTime() - 1)).toEqual(until);
  expect(pauseIn(closed, until.getTime())).toBeNull();
  expect(pauseIn(["chat"])).toBeNull();
});
