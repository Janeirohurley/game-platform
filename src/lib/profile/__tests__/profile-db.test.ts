/**
 * Saving a profile and recording matches, against the real database.
 * Creates its own users and removes them. Skipped without DATABASE_URL.
 */
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";

const run = randomUUID().slice(0, 6);
const A = `test-profile-a-${run}`;
const B = `test-profile-b-${run}`;
let signedIn = A;

mock.module("next/headers", () => ({ headers: async () => new Headers() }));
mock.module("next/cache", () => ({ revalidatePath: () => {} }));
mock.module("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: async () => ({ user: { id: signedIn, name: "Test" } }),
      updateUser: async () => ({}),
    },
  },
}));

const { db } = await import("@/lib/db");
const { user } = await import("@/lib/db/schema/auth");
const { saveProfile } = await import("../actions");
const { ensureAchievementCatalogue, ingestMatchResult } = await import("../queries");
const { readPublicGamerProfile } = await import("../read-model");

const read = (userId: string) =>
  readPublicGamerProfile(userId, { viewerUserId: userId, isOwner: true });

const FORM = {
  username: `t_${run}_a`,
  displayName: "Joueur d’essai",
  bio: "Bonjour.",
  countryCode: "bi",
  avatarUrl: "/pieces/avatar-pion-bleu.svg",
  coverUrl: "/pieces/couverture-orange.svg",
  languages: ["fr", "rn"],
  favoriteGames: ["ludo", "tetris"],
  isPublic: false,
};

const play = (gameId: string, winner: string) =>
  ingestMatchResult({
    gameId,
    roomId: `test-${randomUUID()}`,
    participants: [A, B].map((userId) => ({
      userId,
      gameId,
      outcome: userId === winner ? "win" : "loss",
      playerCount: 2,
      durationSeconds: 60,
    })),
  });

(process.env.DATABASE_URL ? describe : describe.skip)("profile (database)", () => {
  beforeAll(async () => {
    await db.insert(user).values(
      [A, B].map((id) => ({ id, name: id, email: `${id}@example.test` })),
    );
    await ensureAchievementCatalogue();
  });
  afterAll(async () => {
    await db.delete(user).where(inArray(user.id, [A, B]));
  });

  test("everything typed is still there after a save", async () => {
    expect(await saveProfile(FORM)).toEqual({ success: true });
    expect(await read(A)).toMatchObject({
      gamerTag: FORM.username,
      displayName: FORM.displayName,
      bio: FORM.bio,
      country: "BI",
      countryName: "Burundi",
      avatarUrl: FORM.avatarUrl,
      coverUrl: FORM.coverUrl,
      languages: FORM.languages,
      favoriteGameIds: FORM.favoriteGames,
      isPublic: false,
    });
  });

  test("only the pictures of the site or an online address are accepted", async () => {
    for (const avatarUrl of ["/pieces/jeu-ludo.svg", "/autre.svg", "javascript:alert(1)"]) {
      expect(await saveProfile({ ...FORM, avatarUrl })).toMatchObject({ success: false });
    }
  });

  test("a released name waits for its owner, and only for them", async () => {
    expect(await saveProfile({ ...FORM, username: `t_${run}_new` })).toEqual({ success: true });
    signedIn = B;
    expect(await saveProfile({ ...FORM, username: `t_${run}_NEW` })).toMatchObject({
      message: "Ce pseudo est déjà pris. Essaies-en un autre.",
    });
    expect(await saveProfile(FORM)).toMatchObject({
      message: "Ce pseudo vient d’être libéré : il reste réservé quelques jours.",
    });
    expect(await saveProfile({ ...FORM, username: `t_${run}_b` })).toEqual({ success: true });
    signedIn = A;
    expect(await saveProfile(FORM)).toEqual({ success: true });
  });

  test("matches: totals over every game, real rating change", async () => {
    const games = ["ludo", "chess", "checkers", "rally", "tetris"];
    for (const game of games) await play(game, A);
    let profile = await read(A);
    expect(profile).toMatchObject({ gamesPlayed: 5, currentStreak: 5, bestStreak: 5 });
    expect(profile.activity.map((match) => match.ratingDelta)).toEqual([16, 16, 16, 16, 16]);

    for (const game of games) await play(game, B);
    profile = await read(A);
    expect(profile).toMatchObject({ gamesPlayed: 10, currentStreak: -5, bestStreak: 5 });
    expect(profile.activity.at(0)?.ratingDelta).toBe(-16);
    const won = profile.achievements.filter((a) => a.unlockedAt).map((a) => a.code);
    // Ten matches over five games, three wins in a row over three games.
    expect(won.sort()).toEqual(["first-win", "streak-3", "ten-matches"]);
  }, 30_000);
});
