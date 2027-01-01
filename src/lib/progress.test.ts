import { expect, test } from "bun:test";

import { begin, isBusy, pageAsked, pageShown } from "./progress";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

test("the bar stays until the last answer, without a hole between two requests", async () => {
  const first = begin();
  const second = begin();
  first();
  first();
  await wait(200);
  expect(isBusy()).toBe(true);
  second();
  await wait(50);
  const third = begin();
  await wait(200);
  expect(isBusy()).toBe(true);
  third();
  await wait(200);
  expect(isBusy()).toBe(false);
});

test("a second page asked before the first came is one wait", async () => {
  pageAsked();
  pageAsked();
  pageShown();
  await wait(200);
  expect(isBusy()).toBe(false);
});
