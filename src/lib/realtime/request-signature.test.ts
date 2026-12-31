import { afterAll, beforeAll, expect, test } from "bun:test";
import { createHmac } from "node:crypto";

import { verifyRealtimeSignature } from "./request-signature";

const SECRET = "a-secret-for-this-test-only";
const before = process.env.REALTIME_TOKEN_SECRET;
beforeAll(() => {
  process.env.REALTIME_TOKEN_SECRET = SECRET;
});
afterAll(() => {
  if (before === undefined) delete process.env.REALTIME_TOKEN_SECRET;
  else process.env.REALTIME_TOKEN_SECRET = before;
});

const sign = (text: string) => `sha256=${createHmac("sha256", SECRET).update(text).digest("hex")}`;

test("a signed body passes, a changed one does not", () => {
  const body = JSON.stringify({ action: "stats" });
  expect(verifyRealtimeSignature(body, sign(body))).toBe(true);
  expect(verifyRealtimeSignature(`${body} `, sign(body))).toBe(false);
  expect(verifyRealtimeSignature(body, null)).toBe(false);
});

test("the start of a public join token is never a signed body", () => {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${part({ alg: "HS256", typ: "JWT" })}.${part({ role: "spectator" })}`;
  expect(verifyRealtimeSignature(token, sign(token))).toBe(false);
});
