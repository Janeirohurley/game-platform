/** The rules of the copies: names, hours, and what is kept. Nothing here touches a file. */
import type { BackupSettings, CopyKind, Reminder, Rhythm } from "../src/lib/backup/types";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Burundi, no summer time: the same as src/lib/admin/format.ts. */
const ZONE = 2 * HOUR;

export const FIRST: BackupSettings = {
  rhythm: { on: false, every: 1, at: "02:00", keepAll: 7, keepDays: 90 },
  reminder: { on: false, every: 7, at: "08:00" },
};

const NAME = /^game-arena_([0-9a-f]{8})_(\d{4}-\d\d-\d\d)_(\d\d)(\d\d)(\d\d)Z_(auto|main|avant|import)\.dump\.age$/;

/** `mark` says which key opens it: the copies of another site in the same folder are never touched. */
export const nameOf = (mark: string, at: Date, kind: CopyKind) =>
  `game-arena_${mark}_${at.toISOString().slice(0, 10)}_${at.toISOString().slice(11, 19).replaceAll(":", "")}Z_${kind}.dump.age`;

export function readName(name: string): { mark: string; at: Date; kind: CopyKind } | null {
  const [, mark, day, h, m, s, kind] = NAME.exec(name) ?? [];
  const at = new Date(`${day}T${h}:${m}:${s}Z`);
  return mark && !Number.isNaN(at.getTime()) ? { mark, at, kind: kind as CopyKind } : null;
}

/** The last time it should have happened, now or before. */
export function lastSlot(now: Date, hours: number, at: string): Date {
  const [h, m] = at.split(":").map(Number);
  const start = h * HOUR + m * 60_000 - ZONE;
  const every = hours * HOUR;
  return new Date(Math.floor((now.getTime() - start) / every) * every + start);
}

export const nextSlot = (now: Date, { every, at }: Pick<Rhythm, "every" | "at">) =>
  new Date(lastSlot(now, every, at).getTime() + every * HOUR);

/** `last`: the newest copy made by itself. Null: the first one leaves at once. */
export const copyIsDue = (now: Date, rhythm: Rhythm, last: Date | null) =>
  rhythm.on && (!last || last < lastSlot(now, rhythm.every, rhythm.at));

/** Since when a download is late; null when all is well. `since`: when the reminder was switched on. */
export function downloadDue(now: Date, { on, every, at }: Reminder, last: Date | null, since: Date): Date | null {
  if (!on) return null;
  const slot = lastSlot(now, every * 24, at);
  return slot > since && (!last || last < slot) ? slot : null;
}

/** The copies which are too old. The newest one always stays, and so do the files somebody brought. */
export function tooOld(names: string[], { keepAll, keepDays }: Pick<Rhythm, "keepAll" | "keepDays">, now: Date): string[] {
  const copies = names
    .flatMap((name) => {
      const read = readName(name);
      return read && read.kind !== "import" ? [{ name, at: read.at.getTime() }] : [];
    })
    .sort((a, b) => b.at - a.at);
  const days = new Set<number>();
  return copies
    .filter(({ at }, index) => {
      const age = now.getTime() - at;
      if (index === 0 || age <= keepAll * DAY) return false;
      const day = Math.floor((at + ZONE) / DAY);
      const first = !days.has(day);
      days.add(day);
      return !first || age > keepDays * DAY;
    })
    .map(({ name }) => name);
}
