import { afterEach, expect, test } from "bun:test";

import { readTalk } from "@/lib/realtime/talk";
import { ruleText } from "@/lib/admin/journal";
import { readClosedRules, refuseClosed, RULES, setRule } from "./site-rules";

afterEach(async () => {
  for (const rule of await readClosedRules()) await setRule(rule, true);
});

test("a rule is closed once, opened once, and the others stay", async () => {
  expect(await setRule("game:ludo", false)).toBe(true);
  expect(await setRule("game:ludo", false)).toBe(false);
  await Promise.all([setRule("chat", false), setRule("video:chess", false)]);
  expect((await readClosedRules()).sort()).toEqual(["chat", "game:ludo", "video:chess"]);
  expect(await setRule("chat", true)).toBe(true);
  expect(await setRule("chat", true)).toBe(false);
  expect((await readClosedRules()).sort()).toEqual(["game:ludo", "video:chess"]);
});

test("an unknown rule is refused", async () => {
  expect(setRule("game:poker", false)).rejects.toMatchObject({ code: "validation" });
});

test("only the closed way refuses", async () => {
  await setRule("deposit:system", false);
  await refuseClosed("withdrawal:system");
  expect(refuseClosed("deposit:system")).rejects.toMatchObject({ code: "invalid_state", details: { closed: true } });
});

test("every rule has its words, and the talk is read back", () => {
  for (const rule of RULES) expect(ruleText(rule)).not.toContain("null");
  expect(ruleText("chat:ludo")).toBe("le chat dans Ludo");
  expect(readTalk("video,,chat,x")).toEqual(["chat", "video"]);
});
