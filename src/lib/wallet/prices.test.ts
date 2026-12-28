import { describe, expect, it } from "bun:test";

import { payoutText, pointPrices } from "./prices";

const rates = (buyMinorPerPoint: number | null, sellMinorPerPoint: number, currency = "BIF") =>
  pointPrices({ currency, buyMinorPerPoint, sellMinorPerPoint });

describe("pointPrices", () => {
  it("says when no price was chosen, without any warning", () => {
    expect(rates(null, 10)).toEqual({
      buy: "Prix pas encore fixé",
      sell: "1 point = 10 BIF",
      losing: false,
    });
  });

  it("only warns when a point is withdrawn for more than it costs", () => {
    expect(rates(12, 10)).toEqual({
      buy: "1 point = 12 BIF",
      sell: "1 point = 10 BIF",
      losing: false,
    });
    expect(rates(10, 10).losing).toBe(false);
    expect(rates(9, 10).losing).toBe(true);
  });
});

describe("payoutText", () => {
  const settings = { currency: "USD", sellMinorPerPoint: 20 };

  it("keeps the amount fixed when the request was sent", () => {
    const request = { amountMinor: 100, payoutMinor: 500, payoutCurrency: "BIF" };
    expect(payoutText(request, settings)).toBe("500 BIF");
  });

  it("only estimates the old requests", () => {
    const request = { amountMinor: 100, payoutMinor: null, payoutCurrency: null };
    expect(payoutText(request, settings)).toBe("environ 20.00 USD");
  });
});
