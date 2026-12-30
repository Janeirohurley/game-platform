const BROWSERS: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/SamsungBrowser/, "Samsung Internet"],
  [/Firefox|FxiOS/, "Firefox"],
  [/Chrome|CriOS/, "Chrome"],
  [/Safari/, "Safari"],
];

const SYSTEMS: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Mac OS X|Macintosh/, "Mac"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

/** « Chrome sur Linux », from what the browser says of itself. */
export function deviceOf(userAgent: string | null | undefined) {
  const find = (names: [RegExp, string][]) =>
    names.find(([pattern]) => pattern.test(userAgent ?? ""))?.[1];
  const browser = find(BROWSERS);
  const system = find(SYSTEMS);
  return {
    name:
      browser && system ? `${browser} sur ${system}` : (browser ?? system ?? "Appareil inconnu"),
    mobile: /iPhone|iPad|Android/.test(system ?? ""),
  };
}

/** Null for an address made of zeros, which says nothing. */
export const realAddress = (ip: string | null | undefined) =>
  ip && /[1-9a-f]/i.test(ip) ? ip : null;

/** « aujourd’hui », « hier », « le 20 déc. »: this date only moves once a day. */
export function seenOn(value: Date | string, now = new Date()): string {
  const date = new Date(value);
  const day = (moment: Date) =>
    Date.UTC(moment.getFullYear(), moment.getMonth(), moment.getDate()) / 86_400_000;
  const days = day(now) - day(date);
  if (days <= 0) return "aujourd’hui";
  if (days === 1) return "hier";
  return `le ${new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  }).format(date)}`;
}
