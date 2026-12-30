import { z } from "zod";

import { currencyExponent, MONEY_CODES } from "./currencies";
import { formatMoney } from "./money";

/** What one US dollar is worth in each currency we know, and when. */
export interface Rates {
  perDollar: Record<string, number>;
  at: number;
}

const answer = z.object({
  USD: z.object(Object.fromEntries(MONEY_CODES.map((code) => [code, z.number().positive()]))),
  timestamp: z.number(),
});

const FRESH_MS = 10 * 60 * 1000;
let kept: { rates: Rates; until: number } | null = null;

/** Today's rates from yadio.io; null when it does not answer: the prices are then typed by hand. */
export async function getRates(): Promise<Rates | null> {
  if (kept && kept.until > Date.now()) return kept.rates;
  try {
    const response = await fetch("https://api.yadio.io/exrates/USD", {
      cache: "no-store",
      signal: AbortSignal.timeout(2_500),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { USD, timestamp } = answer.parse(await response.json());
    kept = { rates: { perDollar: USD, at: timestamp }, until: Date.now() + FRESH_MS };
    return kept.rates;
  } catch (error) {
    console.warn("[rates] yadio.io:", error instanceof Error ? error.message : error);
    return null;
  }
}

/** The same price in another currency, in its smallest units, not rounded. */
export function convertMinor(minor: number, from: string, to: string, { perDollar }: Rates): number {
  const major = minor / 10 ** (currencyExponent(from) ?? 0);
  return (major / perDollar[from]) * perDollar[to] * 10 ** (currencyExponent(to) ?? 0);
}

/** The currency somebody reads the prices in; the prices themselves do not move. */
export interface MoneyView {
  currency: string;
  rates: Rates;
}

/** An amount in the reader's currency, down to a thousandth; below a hundredth, two useful digits. */
export function readMoney(minor: number, currency: string, view?: MoneyView | null): string {
  if (!view || view.currency === currency) return formatMoney(minor, currency);
  const major = convertMinor(minor, currency, view.currency, view.rates) / 10 ** (currencyExponent(view.currency) ?? 0);
  const digits = major < 0.01 ? { maximumSignificantDigits: 2 } : { maximumFractionDigits: 3 };
  return `${major.toLocaleString("fr-FR", digits)} ${view.currency}`;
}
