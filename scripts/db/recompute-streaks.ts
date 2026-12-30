/**
 * Streaks written before the fix: a run of defeats counted as a best one, and
 * the profile carried the streak of its last game. Replays game_matches.
 *
 *   bun scripts/db/recompute-streaks.ts            shows what would change
 *   bun scripts/db/recompute-streaks.ts --apply    writes it
 *
 * Whoever has matches missing from the history is left alone.
 */
import "dotenv/config";
import { and, asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { gameMatches, gameStats, profiles } from "@/lib/db/schema/profiles";
import { replayStreaks } from "@/lib/profile/progression";

const apply = process.argv.includes("--apply");
type Outcome = "win" | "loss" | "draw";

await db.transaction(async (tx) => {
  const people = await tx.select().from(profiles).for("update");
  const stats = await tx.select().from(gameStats).for("update");
  const matches = await tx.select().from(gameMatches).orderBy(asc(gameMatches.playedAt));

  const check = async (
    label: string,
    row: { gamesPlayed: number; currentStreak: number; bestStreak: number },
    played: typeof matches,
    write: (streaks: ReturnType<typeof replayStreaks>) => Promise<unknown>,
  ) => {
    if (played.length !== row.gamesPlayed) {
      console.log(`${label} : laissé, ${played.length} parties gardées sur ${row.gamesPlayed}`);
      return;
    }
    const next = replayStreaks(played.map(({ outcome }) => outcome as Outcome));
    if (next.currentStreak === row.currentStreak && next.bestStreak === row.bestStreak) return;
    console.log(
      `${label} : en cours ${row.currentStreak} → ${next.currentStreak}, meilleure ${row.bestStreak} → ${next.bestStreak}`,
    );
    if (apply) await write(next);
  };

  for (const profile of people) {
    const own = matches.filter(({ userId }) => userId === profile.userId);
    await check(`@${profile.username}`, profile, own, (next) =>
      tx.update(profiles).set(next).where(eq(profiles.userId, profile.userId)),
    );
    for (const stat of stats.filter(({ userId }) => userId === profile.userId)) {
      await check(
        `@${profile.username}, ${stat.gameId}`,
        stat,
        own.filter(({ gameId }) => gameId === stat.gameId),
        (next) =>
          tx
            .update(gameStats)
            .set(next)
            .where(and(eq(gameStats.userId, stat.userId), eq(gameStats.gameId, stat.gameId))),
      );
    }
  }
});
console.log(apply ? "Écrit." : "Rien n’est écrit : ajoute --apply pour l’appliquer.");
process.exit(0);
