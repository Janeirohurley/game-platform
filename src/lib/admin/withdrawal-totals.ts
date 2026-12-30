import { wide } from "@/components/wallet/wallet-shared";
import { formatMoney } from "@/lib/wallet/money";
import type { PointRates } from "@/lib/wallet/prices";

/** The requests of one status paid in one currency. */
export interface WithdrawalSum {
  status: string;
  payoutCurrency: string | null;
  count: number;
  amountMinor: number;
  /** Null for the requests older than the fixed amounts. */
  payoutMinor: number | null;
  oldest: Date;
}

export interface WithdrawalTotal {
  count: number;
  points: number;
  /** « 36 000 BIF », with « environ » as long as one amount is not fixed. */
  money: string;
  oldest: Date | null;
}

type Settings = Pick<PointRates, "currency" | "sellMinorPerPoint">;

function total(sums: WithdrawalSum[], settings: Settings): WithdrawalTotal {
  const byCurrency = new Map<string, number>();
  let estimated = false;
  for (const sum of sums) {
    const fixed = sum.payoutMinor !== null && sum.payoutCurrency !== null;
    if (!fixed) estimated = true;
    const currency = sum.payoutCurrency ?? settings.currency;
    const minor = fixed ? sum.payoutMinor! : sum.amountMinor * settings.sellMinorPerPoint;
    byCurrency.set(currency, (byCurrency.get(currency) ?? 0) + minor);
  }
  const amounts = [...byCurrency].map(([currency, minor]) => wide(formatMoney(minor, currency)));
  return {
    count: sums.reduce((all, sum) => all + sum.count, 0),
    points: sums.reduce((all, sum) => all + sum.amountMinor, 0),
    money: `${estimated ? "environ " : ""}${amounts.join(" et ") || formatMoney(0, settings.currency)}`,
    oldest: sums.length ? new Date(Math.min(...sums.map((sum) => sum.oldest.getTime()))) : null,
  };
}

/** An accepted request which is not paid yet is still to handle. */
export function withdrawalTotals(sums: WithdrawalSum[], settings: Settings) {
  const of = (...statuses: string[]) =>
    total(sums.filter((sum) => statuses.includes(sum.status)), settings);
  return {
    handle: of("pending", "approved"),
    pending: of("pending"),
    approved: of("approved"),
    paid: of("paid"),
    rejected: of("rejected"),
  };
}
