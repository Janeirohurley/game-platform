import { formatMoney } from "./money";

export interface PointRates {
  currency: string;
  /** What ONE point costs, in the smallest units. Null: not chosen yet. */
  buyMinorPerPoint: number | null;
  /** What ONE point gives back, in the smallest units. */
  sellMinorPerPoint: number;
}

/** Both prices « per point ». */
export function pointPrices({ currency, buyMinorPerPoint, sellMinorPerPoint }: PointRates) {
  return {
    buy:
      buyMinorPerPoint === null
        ? "Prix pas encore fixé"
        : `1 point = ${formatMoney(buyMinorPerPoint, currency)}`,
    sell: `1 point = ${formatMoney(sellMinorPerPoint, currency)}`,
    /** A point is withdrawn for more than it costs. */
    losing: buyMinorPerPoint !== null && sellMinorPerPoint > buyMinorPerPoint,
  };
}

/** What a withdrawal pays: fixed, or « environ » on the requests older than that. */
export function payoutText(
  request: { amountMinor: number; payoutMinor: number | null; payoutCurrency: string | null },
  settings: Pick<PointRates, "currency" | "sellMinorPerPoint">,
): string {
  if (request.payoutMinor !== null && request.payoutCurrency !== null) {
    return formatMoney(request.payoutMinor, request.payoutCurrency);
  }
  const estimate = settings.sellMinorPerPoint * request.amountMinor;
  return Number.isSafeInteger(estimate)
    ? `environ ${formatMoney(estimate, settings.currency)}`
    : "—";
}
