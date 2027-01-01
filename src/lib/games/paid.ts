import { LEGAL } from "@/lib/legal";
import { sharePaidPot, siteShare, splitFits } from "./paid-share";
import { autoSplitNear, gapOf, isSplit, NO_STAKE, type Stake } from "./stake";

/** Paid matches, on the screens. The server sets every rule and every price. */

/** The settings a player needs. No rules at all while paid matches are closed. */
export interface PaidRules {
  min: number;
  max: number;
  /** Ready-made prices, chosen by the administrator. */
  quick: number[];
  /** The part of the site, in hundredths of a percent. */
  rakeBps: number;
  /** What one point costs, in the smallest units; null: no price yet. */
  buy: { minorPerPoint: number; currency: string } | null;
}

/** The entry of a paid table, frozen when it opens. */
export interface PaidStake extends Stake {
  unit: "points";
}

export const isPaid = (stake: Stake & { unit?: string }): stake is PaidStake =>
  stake.amount > 0 && stake.unit === "points";

/** The French space between thousands is too thin for these fonts. */
export const whole = (value: number) =>
  value.toLocaleString("fr-FR").replaceAll("\u202f", "\u00a0");

/** « 100 points », « 1 point ». */
export const money = (amount: number) =>
  `${whole(amount)}\u00a0point${Math.abs(amount) < 2 ? "" : "s"}`;

/** « 10 000 » typed by hand, NaN when it is no whole number. */
export function readAmount(text: string): number {
  const digits = text.replace(/\s/g, "");
  return /^\d{1,12}$/.test(digits) ? Number(digits) : NaN;
}

/** What each paid place wins at a full table, once the site took its part. */
export function gainsOf(
  { amount, split }: Stake,
  players: number,
  rakeBps: number,
): number[] {
  const pot = amount * players;
  return sharePaidPot(
    pot - siteShare(pot, rakeBps),
    split,
    split.map((_, index) => index + 1),
  );
}

/** The part of the site in percent: « 5 », « 2,5 ». */
export const rakeText = (rakeBps: number) =>
  (rakeBps / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 });

/** Whatever was remembered, as the entry of a table of that size. */
export function cleanEntry(raw: unknown, players: number): PaidStake | null {
  const { amount, split, unit } = (raw ?? {}) as Partial<PaidStake>;
  if (unit !== "points" || amount === undefined || !Number.isSafeInteger(amount) || amount <= 0) {
    return null;
  }
  if (isSplit(split, players) && splitFits(split, players)) return { amount, unit, split };
  // Fewer players than before: a computed sharing is computed again.
  const gap = players > 2 && Array.isArray(split) ? gapOf(split) : undefined;
  return {
    amount,
    unit,
    split: gap === undefined ? NO_STAKE.split : autoSplitNear(players - 1, gap),
  };
}

/** « d’Aline », « d’Yves », « de Kevin ». */
export const ofName = (name: string) =>
  /^([aeiouàâéèêëîïôûœ]|y[^aeiou])/i.test(name) ? `d’${name}` : `de ${name}`;

/** Said to a player whose points an administrator froze. */
export const FROZEN = `Tes points sont bloqués pour le moment. Écris-nous à ${LEGAL.contact}.`;

/** Why the game server or the site refused, in words. */
export function refusalText(reason: string | undefined): string | undefined {
  const texts: Record<string, string> = {
    closed: "Les parties payantes sont fermées pour le moment.",
    price: "Ce prix n’est plus permis. Choisis-en un autre.",
    split: "Ce partage ne va pas avec ce nombre de joueurs.",
    bots: "Pas de robot dans une partie payante.",
    account: "Ton compte ne peut pas payer. Vérifie d’abord ton e-mail.",
    "other-match": "Tu as déjà payé une autre partie. Finis-la d’abord.",
    "no-points": "Il te manque des points.",
    frozen: FROZEN,
    started: "La partie a déjà commencé.",
    unavailable: "Le site ne répond pas. Si tes points sont partis, ils reviennent tout seuls.",
  };
  return reason === undefined ? undefined : texts[reason];
}
