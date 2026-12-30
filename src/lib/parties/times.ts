/** The hours and the elapsed times of the matches, in words. */

const two = (value: number) => String(value).padStart(2, "0");

/** « 40 s », « 4 min », « 1 h 05 »; with the seconds for a match under way: « 14:07 ». */
export function elapsedText(ms: number, running: boolean): string {
  const total = Math.max(0, Math.floor(ms / 1_000));
  const hours = Math.floor(total / 3_600);
  const minutes = Math.floor(total / 60) % 60;
  if (running) {
    return hours > 0
      ? `${hours}:${two(minutes)}:${two(total % 60)}`
      : `${minutes}:${two(total % 60)}`;
  }
  if (hours > 0) return `${hours}\u00a0h\u00a0${two(minutes)}`;
  return minutes > 0 ? `${minutes}\u00a0min` : `${total}\u00a0s`;
}

/** « à 19:38 », « hier à 23:50 », « le 12/11 à 08:05 », on the clock of the device. */
export function hourText(at: number, now: number): string {
  const date = new Date(at);
  const hour = `à ${two(date.getHours())}:${two(date.getMinutes())}`;
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  if (at >= midnight) return hour;
  // A day may last 23 or 25 hours.
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (at >= yesterday.setHours(0, 0, 0, 0)) return `hier ${hour}`;
  return `le ${two(date.getDate())}/${two(date.getMonth() + 1)} ${hour}`;
}
