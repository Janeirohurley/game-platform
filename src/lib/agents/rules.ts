/** The arithmetic of the agents. Pure: the screens and the services share it. */
import { dayStart } from "@/lib/leaderboard/periods";

/** A number to type lives ten minutes, and dies after five mistakes. */
export const SECRET_MINUTES = 10;
export const SECRET_TRIES = 5;
/** Wrong numbers in one day, for an agent and for a player: then it is a guess. */
export const DAILY_TRIES = 15;

export const DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

interface Prices {
  buyMinorPerPoint: number | null;
  sellMinorPerPoint: number;
}

/**
 * A withdrawal at an agent: the agent gives the money of the withdrawal price
 * and receives points worth that money at the purchase price, the only price
 * of an agent. The rest goes back to the site. Rounded up: never at the cost
 * of the agent. Null: no price, or a point is worth more back than it costs.
 */
export function withdrawalTerms(points: number, { buyMinorPerPoint: buy, sellMinorPerPoint: sell }: Prices) {
  if (!buy || sell > buy || !Number.isSafeInteger(points * buy) || points <= 0) return null;
  const moneyMinor = points * sell;
  const agentPoints = Math.ceil(moneyMinor / buy);
  return { moneyMinor, agentPoints, fee: points - agentPoints };
}

/** Whole points, rounded down. */
export const commissionOf = (points: number, bps: number) => Math.floor((points * bps) / 10_000);

const DAY = 86_400_000;
/** Whatever was earned before this moment can be received: the last payday, at midnight in Burundi. */
export function lastPayday(payday: number, now = Date.now()): Date {
  const today = dayStart(now);
  // The noon of the day in Burundi is the same day in UTC.
  const weekday = new Date(today + DAY / 2).getUTCDay() || 7;
  return new Date(today - ((weekday - payday + 7) % 7) * DAY);
}
export const nextPayday = (payday: number, now = Date.now()) => new Date(lastPayday(payday, now).getTime() + 7 * DAY);

/** What the difference between the two prices leaves, in hundredths of a percent. */
export const marginBps = ({ buyMinorPerPoint: buy, sellMinorPerPoint: sell }: Prices) =>
  buy ? Math.floor(((buy - sell) * 10_000) / buy) : 0;

/** A deposit then a withdrawal of the same points: the site gives more than it keeps, again and again. */
export const losesPoints = (given: { depositBps: number | null; withdrawalBps: number | null }, prices: Prices) =>
  (given.depositBps ?? 0) + (given.withdrawalBps ?? 0) > marginBps(prices);
