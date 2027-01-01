/** Shared with the server (lib/auth.ts): the screen counts down what the link really has. */
export const MAGIC_LINK_SECONDS = 600;
/** Before the same mail can be asked for again. */
export const RESEND_SECONDS = 60;

const BOXES: { domain: RegExp; label: string; href: string }[] = [
  { domain: /^(gmail|googlemail)\.com$/, label: "Ouvrir Gmail", href: "https://mail.google.com/" },
  { domain: /^(outlook|hotmail|live)\.com$/, label: "Ouvrir Outlook", href: "https://outlook.live.com/mail/" },
  { domain: /^yahoo\.[a-z.]+$/, label: "Ouvrir Yahoo Mail", href: "https://mail.yahoo.com/" },
];

/** Where the mails of that address are read; null: nobody knows. */
export function mailboxOf(email: string): { label: string; href: string } | null {
  const domain = email.slice(email.lastIndexOf("@") + 1).trim().toLowerCase();
  const box = BOXES.find((one) => one.domain.test(domain));
  return box ? { label: box.label, href: box.href } : null;
}

/** Counted with the clock: a phone asleep stops its timers. */
export const secondsLeft = (from: number, total: number, now: number): number =>
  Math.min(total, Math.max(0, Math.ceil((from + total * 1000 - now) / 1000)));

/** « 9 min 42 s », « 42 s ». */
export const durationText = (seconds: number): string =>
  seconds >= 60
    ? `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, "0")} s`
    : `${seconds} s`;
