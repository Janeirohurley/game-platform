import { describe, expect, test } from "bun:test";

import { copyIsDue, downloadDue, FIRST, lastSlot, nameOf, nextSlot, readName, tooOld } from "./plan";

const at = (text: string) => new Date(text);
const now = at("2026-12-31T20:30:00Z");

describe("backup plan", () => {
  test("a name says its date, its kind and its key", () => {
    const name = nameOf("0a1b2c3d", now, "auto");
    expect(name).toBe("game-arena_0a1b2c3d_2026-12-31_203000Z_auto.dump.age");
    expect(readName(name)).toEqual({ mark: "0a1b2c3d", at: now, kind: "auto" });
    for (const other of ["../x", "photo.png", name + ".partial", "a/" + name, name.replace("12-31", "13-31")]) expect(readName(other)).toBeNull();
  });

  test("the hour is the one of Burundi", () => {
    expect(lastSlot(now, 24, "02:00")).toEqual(at("2026-12-31T00:00:00Z"));
    expect(nextSlot(now, { every: 24, at: "02:00" })).toEqual(at("2027-01-01T00:00:00Z"));
    expect(lastSlot(now, 6, "02:15")).toEqual(at("2026-12-31T18:15:00Z"));
    expect(lastSlot(now, 1, "02:00")).toEqual(at("2026-12-31T20:00:00Z"));
  });

  test("a copy is due once for each hour, and a missed one leaves late", () => {
    const rhythm = { ...FIRST.rhythm, on: true };
    expect(copyIsDue(now, FIRST.rhythm, null)).toBe(false);
    expect(copyIsDue(now, rhythm, null)).toBe(true);
    expect(copyIsDue(now, rhythm, at("2026-12-31T20:00:04Z"))).toBe(false);
    expect(copyIsDue(now, rhythm, at("2026-12-31T11:00:00Z"))).toBe(true);
  });

  test("the reminder stays until somebody downloads, and never starts in the past", () => {
    const reminder = { on: true, every: 1 as const, at: "08:00" };
    const slot = at("2026-12-31T06:00:00Z");
    const before = at("2026-12-01T00:00:00Z");
    expect(downloadDue(now, reminder, null, before)).toEqual(slot);
    expect(downloadDue(now, reminder, at("2026-12-31T07:00:00Z"), before)).toBeNull();
    expect(downloadDue(now, reminder, null, at("2026-12-31T12:00:00Z"))).toBeNull();
    expect(downloadDue(now, { ...reminder, on: false }, null, before)).toBeNull();
  });

  test("all the last days, then one a day, then nothing", () => {
    const copy = (text: string, kind: "auto" | "import" = "auto") => nameOf("0a1b2c3d", at(text), kind);
    const fresh = copy("2026-12-31T20:00:00Z");
    const recent = copy("2026-12-30T03:00:00Z");
    const lastOfDay = copy("2026-12-20T21:00:00Z");
    const sameDay = copy("2026-12-20T05:00:00Z");
    const ancient = copy("2026-01-01T00:00:00Z");
    const brought = copy("2025-01-01T00:00:00Z", "import");
    const rule = { keepAll: 7, keepDays: 90 };
    expect(tooOld([ancient, sameDay, fresh, brought, "notes.txt", lastOfDay, recent], rule, now)).toEqual([sameDay, ancient]);
    // Nothing newer: the last copy is never thrown away.
    expect(tooOld([ancient], rule, now)).toEqual([]);
  });
});
