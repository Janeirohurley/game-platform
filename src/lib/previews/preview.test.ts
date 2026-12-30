import { expect, test } from "bun:test";
import { existsSync } from "node:fs";

import { listGames } from "@/lib/games/registry";
import { atGame, drawable, fitSize, gamePreviewImage, SITE_IMAGE } from "./preview";

test("every game has its pictures, and an unknown one shows the site", () => {
  for (const { id, slug } of listGames()) {
    // The game server is asked with the slug.
    expect(slug).toBe(id);
    expect(atGame(slug)).toBeDefined();
    expect(existsSync(`public/apercus/${slug}.jpg`)).toBe(true);
    expect(existsSync(`public/apercus/table-${slug}.png`)).toBe(true);
  }
  expect(gamePreviewImage("constructor")).toBe(SITE_IMAGE);
});

test("a long name gets smaller, a short one keeps its size", () => {
  expect(fitSize("Kevin", 124, 530)).toBe(124);
  expect(fitSize("MaximilienLeGrandRoi", 124, 530)).toBeLessThan(60);
  expect(fitSize("W".repeat(24), 124, 530)).toBeGreaterThan(20);
});

test("only the letters of the font are drawn", () => {
  expect(drawable("Éric 🎲 Ñ")).toBe("Eric  N");
  expect(drawable("🎲")).toBe("");
  expect(drawable("a".repeat(80))).toHaveLength(24);
});
