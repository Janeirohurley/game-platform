import { expect, test } from "bun:test";

import { withdrawalTotals, type WithdrawalSum } from "./withdrawal-totals";

const SETTINGS = { currency: "BIF", sellMinorPerPoint: 10 };
const sum = (status: string, count: number, amountMinor: number, payoutMinor: number | null, day = 1): WithdrawalSum => ({
  status, count, amountMinor, payoutMinor,
  payoutCurrency: payoutMinor === null ? null : "BIF",
  oldest: new Date(Date.UTC(2026, 11, day)),
});
const plain = (text: string) => text.replace(/\s/g, " ");

test("2 to check and 1 to pay are 3 to handle; the paid ones are not", () => {
  const totals = withdrawalTotals(
    [sum("pending", 2, 2600, 26000, 5), sum("approved", 1, 1000, 12000, 3), sum("paid", 4, 9000, 90000)],
    SETTINGS,
  );
  expect(totals.handle).toMatchObject({ count: 3, points: 3600, oldest: new Date(Date.UTC(2026, 11, 3)) });
  expect(plain(totals.handle.money)).toBe("38 000 BIF");
  expect(plain(totals.approved.money)).toBe("12 000 BIF");
  expect(totals.paid.count).toBe(4);
});

test("one old request without a fixed amount makes it « environ »", () => {
  const totals = withdrawalTotals([sum("pending", 1, 100, 1500), sum("pending", 1, 50, null)], SETTINGS);
  expect(plain(totals.pending.money)).toBe("environ 2 000 BIF");
});

test("nothing to handle", () => {
  expect(withdrawalTotals([], SETTINGS).handle).toMatchObject({ count: 0, points: 0, oldest: null });
});
