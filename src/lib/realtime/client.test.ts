import { expect, mock, test } from "bun:test";

import { orLeave } from "./client";

const table = () => ({ leave: mock(async () => 0) });
const after = <T>(ms: number, value: T) => new Promise<T>((resolve) => setTimeout(resolve, ms, value));

test("a table which opens in time is kept", async () => {
  const room = table();
  expect(await orLeave(after(1, room), 50)).toBe(room);
  await after(60, null);
  expect(room.leave).not.toHaveBeenCalled();
});

test("a table which opens too late is left, so its entry comes back", async () => {
  const room = table();
  expect(await orLeave(after(40, room), 10).catch((error) => error.message)).toBe("The table took too long to open.");
  await after(60, null);
  expect(room.leave).toHaveBeenCalledTimes(1);
});

test("a refusal comes through as it is", async () => {
  const refusal = new Error("price");
  expect(await orLeave(Promise.reject(refusal), 50).catch((error) => error)).toBe(refusal);
});
