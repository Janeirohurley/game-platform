/**
 * Admin presentation helpers and calculations — pure functions, tested in
 * format.test.ts, kept out of the queries.
 */

import { ago } from "@/components/profile/profile-activity-panel";
import { XP_PER_LEVEL } from "@/lib/db/schema/profiles";
import { wide } from "@/components/wallet/wallet-shared";

/**
 * The days, the hours and « Bonsoir » are the ones of Burundi (UTC+2, no
 * summer time), whatever the zone of the server or of the browser.
 */
const ZONE = "Africa/Bujumbura";
export const ZONE_HOURS = 2;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Midnight in Burundi, today or `daysAgo` days before. */
export function startOfDay(daysAgo: number, now = new Date()): Date {
  const today = Math.floor((now.getTime() + ZONE_HOURS * HOUR) / DAY);
  return new Date((today - daysAgo) * DAY - ZONE_HOURS * HOUR);
}

/** « 2026-12-28 », the day in Burundi. */
export const dayKey = (date: Date) =>
  new Date(date.getTime() + ZONE_HOURS * HOUR).toISOString().slice(0, 10);

/** « 2026-12-28 18:42 »: a spreadsheet can sort it. */
export const stamp = (date: Date) =>
  new Date(date.getTime() + ZONE_HOURS * HOUR).toISOString().slice(0, 16).replace("T", " ");

/** « Bonjour » from 5 h to 17 h, « Bonsoir » after. */
export function greeting(now = new Date()): "Bonjour" | "Bonsoir" {
  const hour = new Date(now.getTime() + ZONE_HOURS * HOUR).getUTCHours();
  return hour >= 5 && hour < 17 ? "Bonjour" : "Bonsoir";
}

const format = (options: Intl.DateTimeFormatOptions, date: Date) =>
  new Intl.DateTimeFormat("fr-FR", { timeZone: ZONE, ...options }).format(date);

/** « 28 déc. », with the year when it is another one. */
export function formatDay(date: Date, now = new Date()): string {
  const sameYear = dayKey(date).slice(0, 4) === dayKey(now).slice(0, 4);
  return format({ day: "numeric", month: "short", year: sameYear ? undefined : "numeric" }, date);
}

/** « 28 déc., 09:12 » */
export const formatDate = (date: Date, now = new Date()) =>
  `${formatDay(date, now)}, ${format({ hour: "2-digit", minute: "2-digit" }, date)}`;

/** « 09:12 » */
export const formatTime = (date: Date) => format({ hour: "2-digit", minute: "2-digit" }, date);

/** « il y a 53 min », « hier », « 4 nov. » */
export function agoText(date: Date, now = new Date()): string {
  const { text, since } = ago(date, now);
  return since ? `il y a ${text}` : text;
}

/** « 45 s », « 3 min », « 1 h 40 ». Zero: not known. */
export function formatDuration(seconds: number): string {
  if (seconds <= 0) return "—";
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return wide(
    `${Math.floor(minutes / 60).toLocaleString("fr-FR")} h${rest ? ` ${String(rest).padStart(2, "0")}` : ""}`,
  );
}

export type Period = 7 | 30 | 90;

export interface DayCount {
  /** « 2026-12-28 » */
  day: string;
  /** « lun. », or « 28 déc. » beyond a week. */
  label: string;
  count: number;
}

/** One entry per day, the empty ones too, ending today. */
export function dailySeries(counts: Map<string, number>, days: Period, now = new Date()): DayCount[] {
  return Array.from({ length: days }, (_, index) => {
    const date = startOfDay(days - 1 - index, now);
    const day = dayKey(date);
    return {
      day,
      label: format(days === 7 ? { weekday: "short" } : { day: "numeric", month: "short" }, date),
      count: counts.get(day) ?? 0,
    };
  });
}

/** « la semaine d’avant », « les 30 jours d’avant » */
export const beforeText = (days: Period) =>
  days === 7 ? "la semaine d’avant" : `les ${days} jours d’avant`;

/** « 12 de plus que la semaine d’avant », never a percentage of nothing. */
export function compareText(now: number, before: number, days: Period): string {
  if (before === 0) return "pas de comparaison";
  if (now === before) return `autant que ${beforeText(days)}`;
  const gap = Math.abs(now - before).toLocaleString("fr-FR");
  return `${wide(gap)} de ${now > before ? "plus" : "moins"} que ${beforeText(days)}`;
}

/** The lines of a chart: whole numbers only, from 0 to at least `max`, without doubles. */
export function chartTicks(max: number): number[] {
  const raw = Math.max(1, max) / 3;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = Math.max(1, [1, 2, 4, 5, 10].find((nice) => nice * power >= raw)! * power);
  const ticks = [0];
  while (ticks.at(-1)! < max || ticks.length < 2) ticks.push(ticks.at(-1)! + step);
  return ticks;
}

/** Each level takes the same XP: 355 XP is level 4, 55 on 100. */
export function levelProgress(level: number, xp: number) {
  const done = Math.min(XP_PER_LEVEL, Math.max(0, xp - (level - 1) * XP_PER_LEVEL));
  return { done, needed: XP_PER_LEVEL, left: XP_PER_LEVEL - done, next: level + 1 };
}

/** A ban which is over is not one any more. */
export const isBanned = (
  account: { banned: boolean | null; banExpires: Date | null },
  now = new Date(),
) => Boolean(account.banned) && (!account.banExpires || account.banExpires > now);

export interface MatchLine {
  roomId: string;
  gameId: string;
  outcome: "win" | "loss" | "draw";
  durationSeconds: number;
  playerCount: number;
  playedAt: Date;
}

export interface Match<Line extends MatchLine> {
  roomId: string;
  gameId: string;
  seconds: number;
  playerCount: number;
  playedAt: Date;
  /** The winner, then the others. */
  players: Line[];
}

const RANK = { win: 0, draw: 1, loss: 2 };

/** `game_matches` has one line per player: one match per table, in the order of the lines. */
export function groupMatches<Line extends MatchLine>(lines: Line[]): Match<Line>[] {
  const byRoom = Map.groupBy(lines, (line) => line.roomId);
  return [...byRoom.values()].map((players) => {
    const [first] = players;
    return {
      roomId: first.roomId,
      gameId: first.gameId,
      seconds: Math.max(...players.map((line) => line.durationSeconds)),
      playerCount: Math.max(players.length, ...players.map((line) => line.playerCount)),
      playedAt: first.playedAt,
      players: players.toSorted((a, b) => RANK[a.outcome] - RANK[b.outcome]),
    };
  });
}

/** « Kevin bat Aline », « Kevin et Diane, nulle » */
export function matchTitle(match: { playerCount: number; players: { name: string; outcome: string }[] }): string {
  const [first, ...others] = match.players;
  if (first.outcome === "draw") return `${match.players.map((player) => player.name).join(" et ")}, nulle`;
  if (first.outcome === "loss") return `${first.name} perd`;
  // The lines of the others can be missing: a deleted account takes its own away.
  if (others.length === 0) return `${first.name} gagne`;
  const rest = match.playerCount - 2;
  return `${first.name} bat ${others[0].name}${rest > 0 ? ` et ${rest} autre${rest > 1 ? "s" : ""}` : ""}`;
}

/** 1, 2 or 5 followed by zeros, for about four lines; never under 1, an amount has no half. */
export function niceStep(range: number): number {
  const raw = Math.max(range / 3, 1);
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((n) => n * power).find((n) => n >= raw)!;
}
