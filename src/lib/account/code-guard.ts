/** Six digits are few: after some wrong tries, nothing is read for an hour. */
const TRIES = 5;
const LOCK_MS = 60 * 60_000;

/** A sentence for the screen: this code did not open. */
export class CodeError extends Error {}

export function refuseLocked({ lockedUntil }: { lockedUntil: Date | null }): void {
  const left = lockedUntil ? Math.ceil((lockedUntil.getTime() - Date.now()) / 60_000) : 0;
  if (left > 0) throw new CodeError(`Trop d’erreurs. Réessaie dans ${left} minute${left > 1 ? "s" : ""}.`);
}

/** What to keep after a wrong try, and what to say. */
export function afterWrong({ tries }: { tries: number }) {
  const left = TRIES - tries - 1;
  return left > 0
    ? { kept: { tries: tries + 1 }, error: new CodeError(`Ce n’est pas le bon code. Il te reste ${left} essai${left > 1 ? "s" : ""}.`) }
    : { kept: { tries: 0, lockedUntil: new Date(Date.now() + LOCK_MS) }, error: new CodeError("Trop d’erreurs. Réessaie dans 1 heure.") };
}

export const RIGHT = { tries: 0, lockedUntil: null };
