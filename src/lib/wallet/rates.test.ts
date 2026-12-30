import { afterEach, expect, spyOn, test } from "bun:test";

import { MONEY_CODES } from "./currencies";
import { convertMinor, getRates, readMoney } from "./rates";

const rates = { perDollar: { USD: 1, BIF: 6000, RWF: 1500, EUR: 0.5 }, at: 0 };
const web = spyOn(globalThis, "fetch");
afterEach(() => void web.mockReset());

test("converts through the dollar, with and without cents", () => {
  expect(convertMinor(10, "BIF", "RWF", rates)).toBeCloseTo(2.5);
  expect(convertMinor(6000, "BIF", "USD", rates)).toBeCloseTo(100);
  expect(convertMinor(100, "USD", "BIF", rates)).toBeCloseTo(6000);
  expect(convertMinor(50, "EUR", "USD", rates)).toBeCloseTo(100);
});

test("a missing, wrong or silent answer gives null, a good one is kept", async () => {
  const good = Object.fromEntries(MONEY_CODES.map((code) => [code, 2]));
  const reply = (body: unknown, status = 200) => web.mockResolvedValueOnce(Response.json(body, { status }));
  web.mockRejectedValueOnce(new Error("offline"));
  expect(await getRates()).toBeNull();
  reply({}, 500);
  expect(await getRates()).toBeNull();
  reply({ USD: { ...good, BIF: 0 }, timestamp: 1 });
  expect(await getRates()).toBeNull();
  reply({ USD: good, timestamp: 1 });
  expect((await getRates())?.perDollar.BIF).toBe(2);
  expect((await getRates())?.at).toBe(1);
  expect(web).toHaveBeenCalledTimes(4);
});

test("a price is read in another currency, down to a thousandth and further when tiny", () => {
  const plain = (text: string) => text.replace(/\s/g, " ");
  const read = (minor: number, currency: string) => plain(readMoney(minor, "BIF", { currency, rates }));
  expect(read(10, "USD")).toBe("0,0017 USD");
  expect(read(10_000, "USD")).toBe("1,667 USD");
  expect(read(10, "RWF")).toBe("2,5 RWF");
  expect(read(10, "BIF")).toBe("10 BIF");
  expect(plain(readMoney(10, "BIF"))).toBe("10 BIF");
});
