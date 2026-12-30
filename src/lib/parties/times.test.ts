import { expect, test } from "bun:test";

import { elapsedText, hourText } from "./times";

test("the elapsed time", () => {
  expect(elapsedText(-5, false)).toBe("0\u00a0s");
  expect(elapsedText(59_999, false)).toBe("59\u00a0s");
  expect(elapsedText(12 * 60_000, false)).toBe("12\u00a0min");
  expect(elapsedText(65 * 60_000, false)).toBe("1\u00a0h\u00a005");
  expect(elapsedText(14 * 60_000 + 7_000, true)).toBe("14:07");
  expect(elapsedText(3_600_000 + 5_000, true)).toBe("1:00:05");
});

test("the hour, today, yesterday and before", () => {
  const now = new Date(2026, 11, 29, 0, 10).getTime();
  expect(hourText(new Date(2026, 11, 29, 0, 5).getTime(), now)).toBe("à 00:05");
  expect(hourText(new Date(2026, 11, 28, 23, 50).getTime(), now)).toBe("hier à 23:50");
  expect(hourText(new Date(2026, 11, 27, 8, 5).getTime(), now)).toBe("le 27/12 à 08:05");
});
