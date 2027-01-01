/**
 * What the site earns or loses: first on made-up days, then on the real
 * services. The part with the database runs inside one transaction which is
 * always taken back: no line stays, and the writes of others are not seen.
 */
import "dotenv/config";
import { afterAll, describe, expect, mock, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";

import * as database from "@/lib/db";
import { dayKey } from "@/lib/admin/format";
import { user } from "@/lib/db/schema/auth";
import { cashEntries } from "@/lib/db/schema/cash";
import { walletSettings, withdrawalRequests } from "@/lib/db/schema/points";
import { ledgerEntries } from "@/lib/db/schema/wallet";
import type { CashFacts } from "../cash-result";

// The services keep using `db`; the test decides which transaction it is.
const real = database.db;
let current = real;
mock.module("@/lib/db", () => ({
  db: new Proxy({} as typeof real, {
    get(_, name) {
      const value = Reflect.get(current, name, current);
      return typeof value === "function" ? value.bind(current) : value;
    },
  }),
}));
const { cashCauses, cashResult, cashTitle, dailyResults, firstDay, isCashOpen, listCash, openCash, readCashFacts } = await import("../cash-result");
const { adjustUserPoints } = await import("../admin-adjustments");
const { rechargeBudget } = await import("../budget");
const { recordCash } = await import("../cash");
const { postInternalMovement } = await import("../engine");
const { fromSitePosting, payoutPosting, stakePosting } = await import("../ledger");
const { getWalletSettings } = await import("../settings");
const { ensureWallet } = await import("../wallet");
const { approveWithdrawalRequest, createWithdrawalRequest, markWithdrawalRequestPaid, rejectWithdrawalRequest } = await import("../withdrawal-requests");

const sum = (causes: ReturnType<typeof cashCauses>) => Object.values(causes).reduce((total, value) => total + value, 0);
/** The result, after checking that both ways give the same. */
const both = (facts: CashFacts, from: string, to: string) => {
  const { result } = cashResult(facts, from, to);
  expect(sum(cashCauses(facts, from, to))).toBe(result);
  return result;
};

const facts = (over: Partial<CashFacts>): CashFacts => ({
  currency: "BIF",
  price: 90,
  openedAt: new Date("2026-12-01T08:00:00Z"),
  // 1 000 points and 50 000 BIF were there before.
  moves: [{ day: "", cause: "sale", players: 1_000, site: 0 }],
  cash: [{ day: "2026-12-01", kind: "opening", currency: "BIF", amount: 50_000, lines: 1 }],
  requests: [],
  ...over,
});
const with_ = (over: Partial<CashFacts>) => {
  const start = facts({});
  return facts({ ...over, moves: [...start.moves, ...(over.moves ?? [])], cash: [...start.cash, ...(over.cash ?? [])] });
};
const line = (day: string, kind: "sale" | "withdrawal" | "expense" | "income" | "agent", amount: number, currency = "BIF") => ({ day, kind, currency, amount, lines: 1 });
const [D1, D2, D3, D4] = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];

describe("the result on made-up days", () => {
  test("the money already there is in the cash, never a gain", () => {
    expect(both(facts({}), D1, D4)).toBe(0);
    expect(cashResult(facts({}), D1, D4)).toEqual({ incoming: 0, outgoing: 0, due: 90_000, cash: 50_000, result: 0 });
  });

  test("a gain, then a loss", () => {
    const sale = { moves: [{ day: D1, cause: "sale", players: 100, site: -100 }], cash: [line(D1, "sale", 10_000)] };
    expect(both(with_(sale), D1, D4)).toBe(1_000);
    const spent = with_({ ...sale, cash: [...sale.cash, line(D2, "expense", -4_000)] });
    expect(both(spent, D1, D4)).toBe(-3_000);
    expect(dailyResults(spent, D1, D3)).toEqual([{ day: D1, result: 1_000 }, { day: D2, result: -3_000 }, { day: D3, result: -3_000 }]);
    // The second day alone starts again from zero.
    expect(both(spent, D2, D2)).toBe(-4_000);
  });

  test("a recharge, and what moves between players and pots, change nothing", () => {
    const moves = [
      { day: D1, cause: null, players: 0, site: 50_000 },
      { day: D1, cause: null, players: 0, site: 0 },
    ];
    expect(both(with_({ moves }), D1, D4)).toBe(0);
  });

  test("gifts, the share of the site, corrections and other money", () => {
    const moves = [
      { day: D1, cause: "gift", players: 50, site: -50 },
      { day: D2, cause: "rake", players: -20, site: 20 },
      { day: D2, cause: "correction", players: -10, site: 10 },
    ];
    const all = with_({ moves, cash: [line(D3, "income", 700)] });
    expect(cashCauses(all, D1, D4)).toEqual({ sales: 0, rake: 1_800, gifts: -4_500, expenses: 0, agents: 0, others: 900 + 700 });
    expect(both(all, D1, D4)).toBe(-1_100);
  });

  test("agents: the rest of a withdrawal, a commission, then cash at the office", () => {
    const moves = [
      { day: D1, cause: "agent", players: -100, site: 100 },
      { day: D2, cause: "commission", players: 5, site: -5 },
      { day: D3, cause: "agent_cash", players: -300, site: 300 },
    ];
    const all = with_({ moves, cash: [line(D3, "agent", -30_000)] });
    expect(cashCauses(all, D1, D4).agents).toBe(100 * 90 - 5 * 90 + 300 * 90 - 30_000);
    both(all, D1, D4);
  });

  test("a withdrawal asked at 90, with a price of 70 today", () => {
    const asked = { day: D1, cause: null, players: -100, site: 0 };
    const request = { points: 100, payoutMinor: 9_000, payoutCurrency: "BIF", opened: D1, closed: null, refused: false };
    const waiting = with_({ price: 70, moves: [asked], requests: [request] });
    expect(both(waiting, D1, D4)).toBe(-2_000);

    const paid = with_({ price: 70, moves: [asked], requests: [{ ...request, closed: D3 }], cash: [line(D3, "withdrawal", -9_000)] });
    expect(both(paid, D1, D4)).toBe(-2_000);
    // Paid in another period than asked: nothing more is lost.
    expect(both(paid, D2, D4)).toBe(0);
    expect(cashResult(paid, D2, D4).outgoing).toBe(9_000);

    const refused = with_({
      price: 70,
      moves: [asked, { ...asked, day: D3, players: 100 }],
      requests: [{ ...request, closed: D3, refused: true }],
    });
    expect(both(refused, D1, D4)).toBe(0);
    expect(both(refused, D1, D2)).toBe(-2_000);
    expect(both(refused, D2, D4)).toBe(2_000);
  });

  test("a withdrawal asked before the start, without a fixed amount", () => {
    const request = { points: 100, payoutMinor: null, payoutCurrency: null, opened: "", closed: D2, refused: false };
    const old = with_({ requests: [request], cash: [line(D2, "withdrawal", -9_000)] });
    expect(cashResult(old, D1, D1).due).toBe(99_000);
    expect(both(old, D1, D4)).toBe(0);
  });

  test("another currency is never added", () => {
    const request = { points: 100, payoutMinor: 300, payoutCurrency: "USD", opened: D1, closed: null, refused: false };
    const mixed = with_({ moves: [{ day: D1, cause: null, players: -100, site: 0 }], requests: [request], cash: [line(D1, "income", 500, "USD")] });
    expect(both(mixed, D1, D4)).toBe(9_000);
    expect(cashResult(mixed, D1, D4)).toMatchObject({ incoming: 0, cash: 50_000, due: 81_000 });
  });

  test("a cause we do not know makes the two ways differ", () => {
    const odd = with_({ moves: [{ day: D1, cause: "?", players: 10, site: -10 }] });
    expect(cashResult(odd, D1, D4).result - sum(cashCauses(odd, D1, D4))).toBe(-900);
  });

  test("a period never starts before the first line", () => {
    const now = new Date("2026-12-30T22:30:00Z"); // the 31st in Burundi
    expect(firstDay(undefined, new Date("2026-11-10T10:00:00Z"), now)).toBe("2026-12-01");
    expect(firstDay("week", new Date("2026-11-10T10:00:00Z"), now)).toBe("2026-12-25");
    expect(firstDay("all", new Date("2026-11-10T10:00:00Z"), now)).toBe("2026-11-10");
    expect(firstDay(undefined, new Date("2026-12-29T23:00:00Z"), now)).toBe("2026-12-30");
  });
});

const local = /@(127\.0\.0\.1|localhost)[:/]/.test(process.env.DATABASE_URL ?? "");
const RUN = `test-cash-${randomUUID().slice(0, 8)}`;
const ADMIN = `${RUN}-admin`;
class TakeBack extends Error {}

(local ? describe : describe.skip)("the result on the real services", () => {
  afterAll(async () => {
    await real.delete(cashEntries).where(eq(cashEntries.adminId, ADMIN));
  });

  test("two clicks write the first money once", async () => {
    const opened = await isCashOpen();
    const written = await Promise.all([1, 2].map(() => openCash({ amountMinor: 0, currency: "BIF", adminId: ADMIN })));
    const lines = await real.$count(cashEntries, eq(cashEntries.kind, "opening"));
    await real.delete(cashEntries).where(eq(cashEntries.adminId, ADMIN));
    expect(written.sort()).toEqual([false, !opened]);
    expect(lines).toBe(1);
  });

  test("both ways stay equal, line after line", async () => {
    const run = async () => {
      const today = dayKey(new Date());
      await getWalletSettings();
      await current.delete(cashEntries);
      const price = (sellMinorPerPoint: number) => current.update(walletSettings).set({ sellMinorPerPoint, currency: "BIF", minWithdrawalPoints: 10 });
      await price(90);
      expect(await readCashFacts()).toBeNull();
      await current.insert(user).values({ id: RUN, name: "Aline", email: `${RUN}@test.invalid` });
      const { id: walletId } = await ensureWallet(RUN, "PTS");
      const admin = { adminId: ADMIN, reason: "test" };
      const read = async () => (await readCashFacts())!;
      const now = async () => both(await read(), today, today);

      // Points from before the first line do not count.
      await rechargeBudget({ ...admin, amountMinor: 10_000, direction: "add", idempotencyKey: `${RUN}-1` });
      await adjustUserPoints({ ...admin, targetUserId: RUN, amountMinor: 500, direction: "credit", kind: "gift" });
      // This transaction is never kept: the lock of the history comes back with it.
      await current.execute(sql`alter table ledger_entries disable trigger history_locked`);
      await current.update(ledgerEntries).set({ createdAt: new Date(Date.now() - 86_400_000) }).where(sql`${ledgerEntries.createdAt} = now()`);
      await openCash({ amountMinor: 50_000, currency: "BIF", adminId: ADMIN });
      const start = cashResult(await read(), today, today);
      expect([await now(), start.cash]).toEqual([0, 50_000]);

      await rechargeBudget({ ...admin, amountMinor: 5_000, direction: "add", idempotencyKey: `${RUN}-2` });
      expect(await now()).toBe(0);

      await adjustUserPoints({ ...admin, targetUserId: RUN, amountMinor: 1_000, direction: "credit", kind: "sale", moneyMinor: 100_000 });
      expect(await now()).toBe(10_000);
      expect(cashResult(await read(), today, today).due).toBe(start.due + 90_000);

      await adjustUserPoints({ ...admin, targetUserId: RUN, amountMinor: 10, direction: "credit", kind: "gift" });
      const move = { currency: "PTS", walletId };
      await postInternalMovement({ ...move, type: "adjustment", posting: fromSitePosting({ walletId, amountMinor: 10 }), idempotencyKey: `${RUN}-3`, metadata: { referralId: RUN } });
      expect(await now()).toBe(8_200);

      await postInternalMovement({ ...move, type: "stake", posting: stakePosting({ walletId, roomId: RUN, amountMinor: 200 }), idempotencyKey: `${RUN}-4` });
      expect(await now()).toBe(8_200);
      await postInternalMovement({
        ...move,
        type: "payout",
        posting: payoutPosting({ roomId: RUN, potMinor: 200, rakeMinor: 20, payouts: [{ walletId, amountMinor: 180 }] }),
        idempotencyKey: `${RUN}-5`,
      });
      expect(await now()).toBe(10_000);

      await adjustUserPoints({ ...admin, targetUserId: RUN, amountMinor: 5, direction: "debit", kind: "correction" });
      expect(await now()).toBe(10_450);

      const cash = { currency: "BIF", adminId: ADMIN };
      await recordCash(current, { ...cash, kind: "expense", amountMinor: -2_000, reason: "Internet", idempotencyKey: `${RUN}-6` });
      await recordCash(current, { ...cash, kind: "income", amountMinor: 550, reason: "Autre", idempotencyKey: `${RUN}-7` });
      expect(await now()).toBe(9_000);

      const ask = async () => (await createWithdrawalRequest({ userId: RUN, points: 100, idempotencyKey: randomUUID() })).request.id;
      const [refused, paid] = [await ask(), await ask()];
      expect(await now()).toBe(9_000);
      // From here the points of the players are worth less, the two requests are not.
      await price(70);
      const lower = await now();
      await rejectWithdrawalRequest({ requestId: refused, ...admin });
      expect(await now()).toBe(lower + 2_000);
      await approveWithdrawalRequest({ requestId: paid, adminId: ADMIN });
      await markWithdrawalRequestPaid({ requestId: paid, adminId: ADMIN });
      expect(await now()).toBe(lower + 2_000);
      const [row] = await current.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, paid));
      expect(row.payoutMinor).toBe(9_000);

      const end = await read();
      const rows = await listCash(end, today);
      expect(rows.map((entry) => cashTitle(entry)).sort()).toEqual(["Argent déjà en caisse au départ", "Autre", "Internet", "Retrait payé à Aline", "Vente à Aline"]);
      // `now()` is the same for the whole transaction: only the ends are in a known order.
      expect([rows[0].after, rows.at(-1)!.kind, rows.at(-1)!.after]).toEqual([139_550, "opening", 50_000]);
      expect(cashResult(end, today, today)).toMatchObject({ cash: 139_550, incoming: 100_550, outgoing: 11_000 });
      expect((await listCash(end, today, { page: 2, pageSize: 2 })).map(({ id }) => id)).toEqual(rows.slice(2, 4).map(({ id }) => id));
      throw new TakeBack();
    };
    const outcome = await real
      .transaction(
        (tx) => {
          current = tx as unknown as typeof real;
          return run();
        },
        { isolationLevel: "repeatable read" },
      )
      .catch((error) => error)
      .finally(() => {
        current = real;
      });
    if (!(outcome instanceof TakeBack)) throw outcome;
    expect(await real.$count(cashEntries, eq(cashEntries.adminId, ADMIN))).toBe(0);
  }, 30_000);
});
