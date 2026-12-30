/**
 * Pure progression rules — no database, fully testable.
 *
 * The ingestion endpoint (app/api/profile/match-results/route.ts) owns
 * one authoritative record per participant and feeds it through here;
 * the returned deltas are what get written to profiles, game_stats and
 * game_matches in a single transaction. Clients never call this: the
 * only caller is server-side and authenticated by REALTIME_TOKEN_SECRET.
 */

import { XP_PER_LEVEL } from "@/lib/db/schema/profiles";

/** One finished match from one participant's point of view. */
export interface ParticipantResult {
    userId: string;
    /** Stable registry id of the game that was played. */
    gameId: string;
    /** "win" | "loss" | "draw" — decided by the room, not the player. */
    outcome: "win" | "loss" | "draw";
    /** Server-measured match duration, in seconds. */
    durationSeconds: number;
    /** Number of seated players at match end. */
    playerCount: number;
    /** Seat index at match end (0 when the game does not use seats). */
    seat?: number;
    /** Gone before the end; absent from an older game server. */
    leftEarly?: boolean;
}

/** Per-participant deltas to persist for a finished match. */
export interface ParticipantDeltas {
    userId: string;
    gameId: string;
    outcome: ParticipantResult["outcome"];
    xpEarned: number;
    ratingDelta: number;
    durationSeconds: number;
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
}

/** XP earned for one match, by outcome. Deliberately modest numbers. */
export function matchXp(
    outcome: ParticipantResult["outcome"],
    playerCount: number,
): number {
    switch (outcome) {
        case "win":
            // Bigger tables are harder to win — a touch more XP.
            return playerCount >= 3 ? 30 : 20;
        case "draw":
            return 10;
        case "loss":
            return 5;
    }
}

/**
 * Elo-like swing for a single match. The absolute value is a house
 * number: simple, clamped, boring on purpose — the point is a credible
 * per-game rating that moves without exploding, not FIDE accuracy.
 */
export function ratingDelta(
    outcome: ParticipantResult["outcome"],
    playerCount: number,
): number {
    const swing = clamp((playerCount - 1) * 16, 8, 48);
    switch (outcome) {
        case "win":
            return swing;
        case "loss":
            return -swing;
        case "draw":
            return Math.round(swing / 4); // a draw drifts slightly up
    }
}

/**
 * Streak after the match. Wins count up, losses count down (negative =
 * active loss streak), a draw preserves whatever was running.
 */
export function nextStreak(
    current: number,
    outcome: ParticipantResult["outcome"],
): number {
    if (outcome === "win") return current > 0 ? current + 1 : 1;
    if (outcome === "loss") return current < 0 ? current - 1 : -1;
    return current;
}

/** Streaks replayed over a whole history, oldest first. Only wins make a best one. */
export function replayStreaks(outcomes: readonly ParticipantResult["outcome"][]) {
    let currentStreak = 0;
    let bestStreak = 0;
    for (const outcome of outcomes) {
        currentStreak = nextStreak(currentStreak, outcome);
        bestStreak = Math.max(bestStreak, currentStreak);
    }
    return { currentStreak, bestStreak };
}

/**
 * The rating change of a recorded match. The oldest rows were written with
 * the change already taken off `ratingBefore`, so it counted twice there:
 * they are recognised by the rule, and shown right without being rewritten.
 */
export function ratingChange(match: {
    outcome: ParticipantResult["outcome"];
    playerCount: number;
    ratingBefore: number;
    ratingAfter: number;
}): number {
    if (match.ratingAfter === 0) return 0; // never rated
    const change = ratingDelta(match.outcome, match.playerCount);
    const doubled = match.ratingAfter !== Math.max(100, match.ratingBefore + change);
    return match.ratingAfter - match.ratingBefore - (doubled ? change : 0);
}

/** Durations are server-measured but clamped defensively (4 h ceiling). */
function saneDuration(seconds: number): number {
    if (!Number.isFinite(seconds) || seconds <= 0) return 0;
    return Math.round(Math.min(seconds, 4 * 60 * 60));
}

export function applyProgression(
    result: ParticipantResult,
): ParticipantDeltas {
    return {
        userId: result.userId,
        gameId: result.gameId,
        outcome: result.outcome,
        xpEarned: matchXp(result.outcome, result.playerCount),
        ratingDelta: ratingDelta(result.outcome, result.playerCount),
        durationSeconds: saneDuration(result.durationSeconds),
    };
}

/** New global values for a `profiles` row, given the deltas. Pure. */
export function nextProfileValues(
    profile: {
        level: number;
        xp: number;
        rating: number;
        gamesPlayed: number;
        wins: number;
        losses: number;
        draws: number;
        currentStreak: number;
        bestStreak: number;
        totalPlaySeconds: number;
    },
    deltas: ParticipantDeltas,
): {
    level: number;
    xp: number;
    rating: number;
    gamesPlayed: number;
    wins: number;
    losses: number;
    draws: number;
    currentStreak: number;
    bestStreak: number;
    totalPlaySeconds: number;
} {
    const xp = profile.xp + deltas.xpEarned;
    // Over every game, not only the last one played.
    const currentStreak = nextStreak(profile.currentStreak, deltas.outcome);
    const outcomeCount = (outcome: ParticipantResult["outcome"]) =>
        deltas.outcome === outcome ? 1 : 0;

    return {
        level: Math.floor(xp / XP_PER_LEVEL) + 1,
        xp,
        rating: Math.max(100, profile.rating + deltas.ratingDelta),
        gamesPlayed: profile.gamesPlayed + 1,
        wins: profile.wins + outcomeCount("win"),
        losses: profile.losses + outcomeCount("loss"),
        draws: profile.draws + outcomeCount("draw"),
        currentStreak,
        bestStreak: Math.max(profile.bestStreak, currentStreak),
        totalPlaySeconds: profile.totalPlaySeconds + deltas.durationSeconds,
    };
}

/** New values for a `game_stats` row, given the deltas. Pure. */
export function nextGameStatsValues(
    stats: {
        gamesPlayed: number;
        wins: number;
        losses: number;
        draws: number;
        rating: number;
        currentStreak: number;
        bestStreak: number;
        totalPlaySeconds: number;
    },
    deltas: ParticipantDeltas,
): {
    gamesPlayed: number;
    wins: number;
    losses: number;
    draws: number;
    rating: number;
    currentStreak: number;
    bestStreak: number;
    totalPlaySeconds: number;
} {
    const outcomeCount = (outcome: ParticipantResult["outcome"]) =>
        deltas.outcome === outcome ? 1 : 0;
    const currentStreak = nextStreak(stats.currentStreak, deltas.outcome);

    return {
        gamesPlayed: stats.gamesPlayed + 1,
        wins: stats.wins + outcomeCount("win"),
        losses: stats.losses + outcomeCount("loss"),
        draws: stats.draws + outcomeCount("draw"),
        rating: Math.max(100, stats.rating + deltas.ratingDelta),
        currentStreak,
        bestStreak: Math.max(stats.bestStreak, currentStreak),
        totalPlaySeconds: stats.totalPlaySeconds + deltas.durationSeconds,
    };
}

// ---------------------------------------------------------------------------
// Achievements — evaluated ONLY inside the ingestion transaction.
// ---------------------------------------------------------------------------

export interface AchievementContext {
    /** Deltas computed for this match, for this participant. */
    deltas: ParticipantDeltas;
    /** The freshly updated totals, over every game. */
    profile: { gamesPlayed: number; currentStreak: number };
    /** The freshly updated per-game row. */
    gameStats: { gamesPlayed: number };
}

export type AchievementRule = (context: AchievementContext) => boolean;

/**
 * Rules keyed by achievement code (see achievements.ts for the texts).
 * Each rule reads ONLY values that were just computed from a real
 * match — a profile view can never satisfy one, and nothing unlocks
 * "just because the user opened their profile".
 */
export const ACHIEVEMENT_RULES: Record<string, AchievementRule> = {
    "first-win": (c) => c.deltas.outcome === "win",
    "ten-matches": (c) => c.profile.gamesPlayed >= 10,
    "fifty-matches": (c) => c.profile.gamesPlayed >= 50,
    "hundred-matches": (c) => c.profile.gamesPlayed >= 100,
    "streak-3": (c) => c.profile.currentStreak >= 3,
    "streak-10": (c) => c.profile.currentStreak >= 10,
    "ludo-25": (c) =>
        c.deltas.gameId === "ludo" && c.gameStats.gamesPlayed >= 25,
    "checkers-25": (c) =>
        c.deltas.gameId === "checkers" && c.gameStats.gamesPlayed >= 25,
};
