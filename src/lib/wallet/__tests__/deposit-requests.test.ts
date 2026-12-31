/** « J'ai payé » against the real database: points given once, money written once. */
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { cashEntries } from "@/lib/db/schema/cash";
import { depositRequests } from "@/lib/db/schema/points";
import { depositRequestSchema } from "@/lib/validation/wallet";
import { getBudget, rechargeBudget } from "../budget";
import { cancelDeposit, createDeposit, listDepositsForUser, receiveDeposit, refuseDeposit } from "../deposit-requests";
import { getBalanceMinor } from "../ledger";
import { pointsFor } from "../prices";
import { getWalletSettings, updateWalletSettings } from "../settings";
import { ensureWallet } from "../wallet";

test("whole points only", () => {
  expect(pointsFor(50_000, 100)).toBe(500);
  expect([pointsFor(150, 100), pointsFor(0, 100), pointsFor(100, null)]).toEqual([null, null, null]);
});

test("the reference and the number are cleaned", () => {
  const sent = { moneyMinor: 100, currency: "BIF", points: 1, reference: " 8f42 k1 ", payerNumber: "+257 79 00 00 01", idempotencyKey: "12345678" };
  expect(depositRequestSchema.parse(sent)).toMatchObject({ reference: "8F42K1", payerNumber: "+25779000001" });
  expect(depositRequestSchema.safeParse({ ...sent, reference: "a" }).success).toBe(false);
  expect(depositRequestSchema.safeParse({ ...sent, payerNumber: "aline" }).success).toBe(false);
});

const suite = process.env.DATABASE_URL?.includes("game_arena_test") ? describe : describe.skip;

suite("deposits (database)", () => {
  const [ONE, TWO] = [`test-dep-${randomUUID()}`, `test-dep-${randomUUID()}`];
  let wallet = "";
  let currency = "";
  const buy = (over: Partial<Parameters<typeof createDeposit>[0]> = {}) =>
    createDeposit({
      userId: ONE, moneyMinor: 1_000, currency, points: 10,
      reference: randomUUID().toUpperCase(), payerNumber: "79000001", idempotencyKey: randomUUID(), ...over,
    });
  const last = async () => (await listDepositsForUser(ONE))[0];
  const fails = async (work: Promise<unknown>) => work.then(() => null, (error) => error.details?.deposit ?? error.code);

  beforeAll(async () => {
    await db.insert(user).values([ONE, TWO].map((id) => ({ id, name: id, email: `${id}@example.test` })));
    wallet = (await ensureWallet(ONE, "PTS")).id;
    await rechargeBudget({ amountMinor: 1_000, direction: "add", reason: "test", adminId: "admin", idempotencyKey: ONE });
    const settings = await getWalletSettings();
    currency = settings.currency;
    await updateWalletSettings({ ...settings, buyMinorPerPoint: 100, updatedBy: "admin" });
  }, 60_000);

  // The base is a copy, thrown away: the ledger is left as it is.
  afterAll(async () => {
    await db.delete(depositRequests).where(inArray(depositRequests.userId, [ONE, TWO]));
  }, 60_000);

  test("two clicks give the points once and write the money once", async () => {
    await buy();
    const { id } = await last();
    expect(await getBalanceMinor(wallet)).toBe(0);
    const budget = await getBudget();
    const answers = await Promise.all([receiveDeposit(id, "admin"), receiveDeposit(id, "admin")]);
    expect(answers.map((one) => one.duplicate).sort()).toEqual([false, true]);
    expect([await getBalanceMinor(wallet), await getBudget()]).toEqual([10, budget - 10]);
    const cash = await db.select().from(cashEntries).where(eq(cashEntries.idempotencyKey, `deposit:${id}`));
    expect(cash).toHaveLength(1);
    expect(cash[0]).toMatchObject({ kind: "sale", amountMinor: 1_000, currency });
    expect(await fails(refuseDeposit(id, "admin", "trop tard"))).toBe("invalid_state");
    expect(await fails(cancelDeposit(id, ONE))).toBe("invalid_state");
  });

  test("a reference buys once, whoever sends it", async () => {
    const reference = randomUUID().toUpperCase();
    const both = await Promise.all([fails(buy({ reference })), fails(buy({ reference, userId: TWO }))]);
    expect(both.filter(Boolean)).toEqual(["reference"]);
  });

  test("dots and dashes do not make another payment", async () => {
    const plain = randomUUID().replaceAll("-", "").toUpperCase();
    const dotted = `${plain.slice(0, 4)}.${plain.slice(4)}`;
    const both = await Promise.all([fails(buy({ reference: plain })), fails(buy({ reference: dotted, userId: TWO }))]);
    expect(both.filter(Boolean)).toEqual(["reference"]);
  });

  test("an administrator does not receive their own purchase", async () => {
    await buy();
    const { id } = await last();
    expect(await fails(receiveDeposit(id, ONE))).toBe("forbidden");
    expect((await last()).status).toBe("pending");
  });

  test("the same send twice is one purchase; a refused one can be sent again", async () => {
    const sent = { reference: randomUUID().toUpperCase(), idempotencyKey: randomUUID() };
    expect([await buy(sent), await buy(sent)]).toEqual([{ duplicate: false }, { duplicate: true }]);
    await refuseDeposit((await last()).id, "admin", "rien reçu");
    expect(await last()).toMatchObject({ status: "refused", adminNote: "rien reçu" });
    expect(await buy({ reference: sent.reference })).toEqual({ duplicate: false });
  });

  test("another price than the one read, or another player, is refused", async () => {
    expect(await fails(buy({ points: 11 }))).toBe("price");
    await buy();
    const { id } = await last();
    expect(await fails(cancelDeposit(id, TWO))).toBe("not_found");
    await cancelDeposit(id, ONE);
    expect(await fails(receiveDeposit(id, "admin"))).toBe("invalid_state");
  });

  test("a budget too low gives nothing and leaves the purchase waiting", async () => {
    const budget = await getBudget();
    await buy({ moneyMinor: (budget + 1) * 100, points: budget + 1 });
    const { id } = await last();
    expect(await fails(receiveDeposit(id, "admin"))).toBe("budget_low");
    expect((await last()).status).toBe("pending");
  });
});
