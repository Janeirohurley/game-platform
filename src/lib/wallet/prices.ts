import { formatMoney } from "./money";
import { readMoney, type MoneyView } from "./rates";

export interface PointRates {
  currency: string;
  /** What ONE point costs, in the smallest units. Null: not chosen yet. */
  buyMinorPerPoint: number | null;
  /** What ONE point gives back, in the smallest units. */
  sellMinorPerPoint: number;
}

/** Both prices « per point ». */
export function pointPrices({ currency, buyMinorPerPoint, sellMinorPerPoint }: PointRates, view?: MoneyView | null) {
  return {
    buy:
      buyMinorPerPoint === null
        ? "Prix pas encore fixé"
        : `1 point = ${readMoney(buyMinorPerPoint, currency, view)}`,
    sell: `1 point = ${readMoney(sellMinorPerPoint, currency, view)}`,
    /** A point is withdrawn for more than it costs. */
    losing: buyMinorPerPoint !== null && sellMinorPerPoint > buyMinorPerPoint,
  };
}

/** The whole points this money buys. Null: no price, or not a whole number of points. */
export function pointsFor(moneyMinor: number, buyMinorPerPoint: number | null): number | null {
  if (!buyMinorPerPoint || moneyMinor <= 0 || moneyMinor % buyMinorPerPoint !== 0) return null;
  return moneyMinor / buyMinorPerPoint;
}

/** What a withdrawal pays: fixed, or « environ » on the requests older than that. */
export function payoutText(
  request: { amountMinor: number; payoutMinor: number | null; payoutCurrency: string | null },
  settings: Pick<PointRates, "currency" | "sellMinorPerPoint">,
  view?: MoneyView | null,
): string {
  if (request.payoutMinor !== null && request.payoutCurrency !== null) {
    const fixed = formatMoney(request.payoutMinor, request.payoutCurrency);
    // The payment itself is a fixed amount: it stays readable.
    return view && view.currency !== request.payoutCurrency
      ? `${fixed}, environ ${readMoney(request.payoutMinor, request.payoutCurrency, view)}`
      : fixed;
  }
  const estimate = settings.sellMinorPerPoint * request.amountMinor;
  return Number.isSafeInteger(estimate)
    ? `environ ${readMoney(estimate, settings.currency, view)}`
    : "—";
}
