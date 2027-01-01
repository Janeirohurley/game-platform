/** The money of the agents, against the real database. */
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";

import { checkDeletion } from "@/lib/account/deletion";
import { db } from "@/lib/db";
import { agentOperations, agents } from "@/lib/db/schema/agents";
import { user } from "@/lib/db/schema/auth";
import { cashEntries } from "@/lib/db/schema/cash";
import { wallets } from "@/lib/db/schema/wallet";
import { gameMatches, profiles } from "@/lib/db/schema/profiles";
import { getBudget, rechargeBudget } from "@/lib/wallet/budget";
import { adjustUserPoints } from "@/lib/wallet/admin-adjustments";
import { postInternalMovement } from "@/lib/wallet/engine";
import { fromSitePosting, getBalanceMinor } from "@/lib/wallet/ledger";
import { getWalletSettings, updateWalletSettings } from "@/lib/wallet/settings";
import { ensureWallet } from "@/lib/wallet/wallet";
import { setRule } from "@/lib/site-rules";
import { agentObstacle, applyAsAgent, decideAgent, isAgent } from "./agents";
import * as op from "./operations";
import { commissionOf, lastPayday, losesPoints, nextPayday, withdrawalTerms } from "./rules";
import { getAgentSettings, saveAgentSettings } from "./settings";

describe("rules", () => {
  test("the agent gets back the money given, at the purchase price", () => {
    const prices = { buyMinorPerPoint: 100, sellMinorPerPoint: 90 };
    expect(withdrawalTerms(1_000, prices)).toEqual({ moneyMinor: 90_000, agentPoints: 900, fee: 100 });
    expect(withdrawalTerms(1, prices)).toEqual({ moneyMinor: 90, agentPoints: 1, fee: 0 });
    expect(withdrawalTerms(10, { ...prices, sellMinorPerPoint: 110 })).toBeNull();
    expect(withdrawalTerms(10, { ...prices, buyMinorPerPoint: null })).toBeNull();
    expect(commissionOf(499, 200)).toBe(9);
  });
  test("commissions above the difference of the prices lose points", () => {
    const prices = { buyMinorPerPoint: 100, sellMinorPerPoint: 90 };
    expect(losesPoints({ depositBps: 500, withdrawalBps: 500 }, prices)).toBe(false);
    expect(losesPoints({ depositBps: 501, withdrawalBps: 500 }, prices)).toBe(true);
  });
  test("the payday starts at midnight in Burundi", () => {
    const monday = Date.parse("2026-12-28T00:00:00+02:00");
    expect(lastPayday(1, monday).getTime()).toBe(monday);
    expect(lastPayday(1, monday - 1).getTime()).toBe(monday - 7 * 86_400_000);
    expect(lastPayday(3, monday + 1).toISOString()).toBe("2026-12-22T22:00:00.000Z");
    expect(nextPayday(1, monday).getTime()).toBe(monday + 7 * 86_400_000);
  });
});

const suite = process.env.DATABASE_URL?.includes("game_arena_test") ? describe : describe.skip;

suite("agents (database)", () => {
  const [AGENT, PLAYER, OTHER, PLAYED] = Array.from({ length: 4 }, () => `test-agt-${randomUUID()}`);
  const all = [AGENT, PLAYER, OTHER, PLAYED];
  const tag = (id: string) => `t${id.slice(9, 21).replace("-", "")}`;
  const about = { fullName: "A B", phone: "79000001", town: "Gitega", place: "Centre" };
  let code = "";
  let currency = "";
  const points = async (id: string) => getBalanceMinor((await ensureWallet(id, "PTS")).id);
  const no = (work: Promise<unknown>) => work.then(() => null, (error) => error.code ?? error.message);
  const key = () => randomUUID();
  const settings = { open: true, depositBps: 200, withdrawalBps: 100, payday: 1, dailyLimitMinor: 1_000_000, office: "Ici", conditions: "Oui" };
  const secretOf = async () => (await op.getRequestForPlayer(PLAYER))!;

  beforeAll(async () => {
    await db.insert(user).values(all.map((id) => ({ id, name: id, email: `${id}@example.test`, emailVerified: true })));
    await db.insert(profiles).values(all.map((id) => ({ userId: id, username: tag(id) })));
    const prices = await getWalletSettings();
    currency = prices.currency;
    await updateWalletSettings({ ...prices, buyMinorPerPoint: 100, sellMinorPerPoint: 90, minWithdrawalPoints: 100, updatedBy: "admin" });
    await rechargeBudget({ amountMinor: 50_000, direction: "add", reason: "test", adminId: "admin", idempotencyKey: AGENT });
    for (const [targetUserId, amountMinor] of [[AGENT, 10_000], [PLAYER, 2_000]] as const) {
      await adjustUserPoints({ targetUserId, amountMinor, direction: "credit", kind: "gift", reason: "test", adminId: "admin" });
    }
  }, 60_000);

  afterAll(async () => {
    await db.delete(agentOperations).where(inArray(agentOperations.agentId, all));
    await db.delete(agents).where(inArray(agents.userId, all));
    await saveAgentSettings({ ...settings, open: false }, "admin");
  }, 60_000);

  test("only a new account which never played", async () => {
    await db.insert(gameMatches).values({
      id: randomUUID(), roomId: randomUUID(), userId: PLAYED, gameId: "ludo", outcome: "win", playedAt: new Date(),
    });
    expect(await agentObstacle(PLAYED)).toContain("déjà joué");
    expect(await no(applyAsAgent(PLAYED, about))).toContain("déjà joué");
    await applyAsAgent(AGENT, about);
    expect(await isAgent(AGENT)).toBe(false);
    await decideAgent(AGENT, "refused", "admin", "Non");
    await applyAsAgent(AGENT, about);
    expect(await no(decideAgent(AGENT, "active", AGENT))).toContain("propre compte");
    code = (await decideAgent(AGENT, "active", "admin")).code!;
    expect(Number(code)).toBeGreaterThan(1_000);
    expect(await isAgent(AGENT)).toBe(true);
    expect(await no(applyAsAgent(AGENT, about))).toContain("déjà agent");
    expect(await checkDeletion(AGENT)).toBe("agent");
  }, 60_000);

  test("everything is refused while the agents are closed", async () => {
    await saveAgentSettings({ ...settings, open: false }, "admin");
    expect(await no(op.depositAtAgent({ agentId: AGENT, username: tag(PLAYER), moneyMinor: 50_000, points: 500, key: key() }))).toContain("fermés");
    expect(await no(saveAgentSettings({ ...settings, payday: null }, "admin"))).not.toBeNull();
    await saveAgentSettings(settings, "admin");
    expect((await getAgentSettings()).open).toBe(true);
  }, 60_000);

  test("a deposit moves the points of the agent, once for two sends", async () => {
    const site = await getBudget();
    const same = key();
    const send = () => op.depositAtAgent({ agentId: AGENT, username: `@${tag(PLAYER).toUpperCase()}`, moneyMinor: 50_000, points: 500, key: same });
    const [first, second] = await Promise.all([send(), send()]);
    expect(first.id).toBe(second.id);
    expect(first.commission).toBe(10);
    expect([await points(AGENT), await points(PLAYER), await getBudget()]).toEqual([9_500, 2_500, site]);
    expect(await no(op.depositAtAgent({ agentId: AGENT, username: tag(PLAYER), moneyMinor: 50_000, points: 501, key: key() }))).toContain("prix");
    expect(await no(op.depositAtAgent({ agentId: AGENT, username: tag(AGENT), moneyMinor: 100, points: 1, key: key() }))).toContain("introuvable");
    // More than the points in hand: nothing moves and nothing stays written.
    expect(await no(op.depositAtAgent({ agentId: AGENT, username: tag(PLAYER), moneyMinor: 960_000, points: 9_600, key: key() }))).not.toBeNull();
    expect(await points(AGENT)).toBe(9_500);
  }, 60_000);

  test("a withdrawal with the code of the agent", async () => {
    const ask = { playerId: PLAYER, code, points: 500, moneyMinor: 45_000, key: key() };
    expect(await no(op.withdrawAtAgent(ask))).toContain("règles");
    await op.acceptAgentRules(PLAYER);
    const site = await getBudget();
    await Promise.all([op.withdrawAtAgent(ask), op.withdrawAtAgent(ask)]);
    expect([await points(AGENT), await points(PLAYER), (await getBudget()) - site]).toEqual([9_950, 2_000, 50]);
    expect(await no(op.withdrawAtAgent({ ...ask, code: "9999999", key: key() }))).toContain("Aucun agent");
    expect(await no(op.withdrawAtAgent({ ...ask, points: 50, moneyMinor: 4_500, key: key() }))).toContain("minimum");
    expect(await no(op.withdrawAtAgent({ ...ask, points: 3_000, moneyMinor: 270_000, key: key() }))).toBe("insufficient_funds");
  }, 60_000);

  test("a prepared withdrawal: one number, five tries, once", async () => {
    const prepare = () => op.prepareWithdrawal({ agentId: AGENT, username: tag(PLAYER), points: 100, key: key() });
    const old = await prepare();
    expect(Object.keys(old)).not.toContain("secret");
    const { id } = await prepare();
    const { secret } = await secretOf();
    const wrong = secret === "000000" ? "000001" : "000000";
    expect(await no(op.confirmWithdrawal({ agentId: AGENT, id: old.id, secret: secret! }))).toContain("plus valable");
    for (let i = 0; i < 4; i++) expect(await op.confirmWithdrawal({ agentId: AGENT, id, secret: wrong })).toBeNull();
    const both = await Promise.all([1, 2].map(() => op.confirmWithdrawal({ agentId: AGENT, id, secret: secret! })));
    expect(both.map((done) => done?.status)).toEqual(["done", "done"]);
    expect([await points(AGENT), await points(PLAYER)]).toEqual([10_040, 1_900]);

    const next = await prepare();
    const right = (await secretOf()).secret!;
    for (let i = 0; i < 5; i++) await op.confirmWithdrawal({ agentId: AGENT, id: next.id, secret: right === "000000" ? "000001" : "000000" });
    expect(await no(op.confirmWithdrawal({ agentId: AGENT, id: next.id, secret: right }))).toContain("plus valable");
    expect(await op.getRequestForPlayer(PLAYER)).toBeNull();
    expect(await points(PLAYER)).toBe(1_900);
  }, 60_000);

  test("a number too old is refused", async () => {
    const { id } = await op.prepareWithdrawal({ agentId: AGENT, username: tag(PLAYER), points: 100, key: key() });
    const { secret } = await secretOf();
    await db.update(agentOperations).set({ expiresAt: new Date(Date.now() - 1) }).where(eq(agentOperations.id, id));
    expect(await no(op.confirmWithdrawal({ agentId: AGENT, id, secret: secret! }))).toContain("plus valable");
    expect(await op.getRequestForPlayer(PLAYER)).toBeNull();
  }, 60_000);

  test("guessing stops for the day, and a number nobody read is never tried", async () => {
    const prepare = () => op.prepareWithdrawal({ agentId: AGENT, username: tag(PLAYER), points: 100, key: key() });
    const wrong = async (id: string) => {
      const { secret } = await secretOf();
      return no(op.confirmWithdrawal({ agentId: AGENT, id, secret: secret === "000000" ? "000001" : "000000" }));
    };
    const { id } = await prepare();
    const rules = (at: Date | null) => db.update(wallets).set({ agentRulesAt: at }).where(eq(wallets.userId, PLAYER));
    await rules(null);
    expect(await no(op.confirmWithdrawal({ agentId: AGENT, id, secret: "000000" }))).toContain("règles");
    await rules(new Date());
    // As if fourteen mistakes were already made today.
    await db.update(agentOperations).set({ tries: 0 }).where(eq(agentOperations.agentId, AGENT));
    await db.update(agentOperations).set({ tries: 14 }).where(eq(agentOperations.id, id));
    const { id: next } = await prepare();
    expect(await wrong(next)).toBeNull();
    expect(await no(op.confirmWithdrawal({ agentId: AGENT, id: next, secret: (await secretOf()).secret! }))).toContain("Trop de mauvais codes");
    await op.cancelOperation(next, PLAYER);
  }, 60_000);

  test("a blocked account moves no points", async () => {
    const send = () => op.depositAtAgent({ agentId: AGENT, username: tag(PLAYER), moneyMinor: 1_000, points: 10, key: key() });
    await db.update(user).set({ banned: true }).where(eq(user.id, AGENT));
    expect(await no(send())).toContain("bloqué");
    // A ban which is over stops nothing, for one or for the other.
    await db.update(user).set({ banned: true, banExpires: new Date(Date.now() - 60_000) }).where(inArray(user.id, [AGENT, PLAYER]));
    const back = await op.withdrawAtAgent({ playerId: PLAYER, code, points: 100, moneyMinor: 9_000, key: key() });
    expect(back.status).toBe("done");
    await db.update(user).set({ banned: false, banExpires: null }).where(inArray(user.id, [AGENT, PLAYER]));
    await db.delete(agentOperations).where(eq(agentOperations.id, back.id));
    await adjustUserPoints({ targetUserId: PLAYER, amountMinor: 100, direction: "credit", kind: "gift", reason: "test", adminId: "admin" });
    await adjustUserPoints({ targetUserId: AGENT, amountMinor: 90, direction: "debit", kind: "correction", reason: "test", adminId: "admin" });
  }, 60_000);

  test("a gift of the referral never becomes money at an agent, for a player or for the agent", async () => {
    const gift = async (id: string, amountMinor: number) => {
      const { id: walletId } = await ensureWallet(id, "PTS");
      await postInternalMovement({
        type: "adjustment", walletId, currency: "PTS", posting: fromSitePosting({ walletId, amountMinor }),
        idempotencyKey: `referral:${randomUUID()}:ami`, metadata: { referralId: randomUUID(), role: "ami", direction: "credit" },
      });
    };
    const mine = await points(PLAYER);
    await gift(PLAYER, 200);
    const all = { playerId: PLAYER, code, points: mine + 100, moneyMinor: (mine + 100) * 90, key: key() };
    expect(await no(op.withdrawAtAgent(all))).toBe("insufficient_funds");
    expect(await points(PLAYER)).toBe(mine + 200);
    const stock = await points(AGENT);
    await gift(AGENT, 100);
    expect(await no(op.askCash({ agentId: AGENT, points: stock + 1, key: key() }))).toContain("pas assez");
    expect(await no(op.depositAtAgent({ agentId: AGENT, username: tag(PLAYER), moneyMinor: (stock + 1) * 100, points: stock + 1, key: key() }))).not.toBeNull();
    expect(await points(AGENT)).toBe(stock + 100);
    for (const [id, amountMinor] of [[PLAYER, 200], [AGENT, 100]] as const) {
      await adjustUserPoints({ targetUserId: id, amountMinor, direction: "debit", kind: "correction", reason: "test", adminId: "admin" });
    }
  }, 60_000);

  test("a ticket is taken by one agent only", async () => {
    await applyAsAgent(OTHER, about);
    await decideAgent(OTHER, "active", "admin");
    const { id } = await op.createTicket({ playerId: PLAYER, points: 100, key: key() });
    expect((await op.readTicket(id))?.operation.points).toBe(100);
    const took = await Promise.allSettled([AGENT, OTHER].map((agentId) => op.takeTicket({ agentId, id })));
    expect(took.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await points(PLAYER)).toBe(1_800);
    expect((await points(AGENT)) + (await points(OTHER))).toBe(10_130);
    const second = await op.createTicket({ playerId: PLAYER, points: 100, key: key() });
    await op.cancelOperation(second.id, OTHER);
    expect(await op.getOperationOfPlayer(second.id, PLAYER)).toBe("pending");
    await op.cancelOperation(second.id, PLAYER);
    expect(await no(op.takeTicket({ agentId: AGENT, id: second.id }))).toContain("plus valable");
  }, 60_000);

  test("the limit of the day, and a suspended agent", async () => {
    await saveAgentSettings({ ...settings, dailyLimitMinor: 120_000 }, "admin");
    expect(await no(op.depositAtAgent({ agentId: AGENT, username: tag(PLAYER), moneyMinor: 50_000, points: 500, key: key() }))).toContain("limite");
    await saveAgentSettings(settings, "admin");
    await decideAgent(OTHER, "suspended", "admin");
    expect(await no(op.depositAtAgent({ agentId: OTHER, username: tag(PLAYER), moneyMinor: 1_000, points: 10, key: key() }))).toContain("service");
  }, 60_000);

  test("commissions wait for the payday, and are received once", async () => {
    expect(await no(op.receiveCommissions(AGENT))).toContain("Rien");
    const { earned } = await op.getAgentNumbers(AGENT);
    expect(earned).toBeGreaterThanOrEqual(16);
    await db.update(agentOperations).set({ doneAt: sql`${agentOperations.doneAt} - interval '8 days'` }).where(eq(agentOperations.agentId, AGENT));
    const before = await points(AGENT);
    const got = await Promise.allSettled([op.receiveCommissions(AGENT), op.receiveCommissions(AGENT)]);
    expect(got.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect((await points(AGENT)) - before).toBe(earned);
    expect((await op.getAgentNumbers(AGENT)).earned).toBe(0);
    expect(await op.listPaidCommissions(AGENT)).toHaveLength(1);
  }, 60_000);

  test("cash at the office: the points leave with the number, the money is written once", async () => {
    const before = await points(AGENT);
    expect(await no(op.askCash({ agentId: AGENT, points: before + 1, key: key() }))).toContain("pas assez");
    const { id, secret, moneyMinor } = await op.askCash({ agentId: AGENT, points: 300, key: key() });
    expect([moneyMinor, await points(AGENT)]).toEqual([30_000, before]);
    expect(await no(op.giveCash({ agentId: AGENT, id, secret: secret!, adminId: AGENT }))).toContain("propre compte");
    const prices = await getWalletSettings();
    await updateWalletSettings({ ...prices, buyMinorPerPoint: 120, updatedBy: "admin" });
    expect(await no(op.giveCash({ agentId: AGENT, id, secret: secret!, adminId: "admin" }))).toContain("prix a changé");
    await updateWalletSettings({ ...prices, updatedBy: "admin" });
    const give = (typed: string) => op.giveCash({ agentId: AGENT, id, secret: typed, adminId: "admin" });
    expect(await give(secret === "000000" ? "000001" : "000000")).toBeNull();
    await Promise.all([give(secret!), give(secret!)]);
    expect(await points(AGENT)).toBe(before - 300);
    const lines = await db.select().from(cashEntries).where(eq(cashEntries.idempotencyKey, `agent:${id}`));
    expect(lines.map((line) => [line.kind, line.amountMinor, line.currency])).toEqual([["agent", -30_000, currency]]);
  }, 60_000);

  test("a closed way refuses what is new, not what was already shown to the agent", async () => {
    await op.acceptAgentRules(PLAYER);
    const ticket = await op.createTicket({ playerId: PLAYER, points: 100, key: key() });
    await setRule("withdrawal:agent", false);
    try {
      const ask = { playerId: PLAYER, code, points: 100, moneyMinor: 9_000, key: key() };
      expect(await no(op.withdrawAtAgent(ask))).toContain("retraits");
      expect(await no(op.createTicket({ playerId: PLAYER, points: 100, key: key() }))).toContain("retraits");
      expect(await no(op.prepareWithdrawal({ agentId: AGENT, username: tag(PLAYER), points: 100, key: key() }))).toContain("retraits");
      expect((await op.takeTicket({ agentId: AGENT, id: ticket.id })).status).toBe("done");
      const deposit = { agentId: AGENT, username: tag(PLAYER), moneyMinor: 10_000, points: 100, key: key() };
      expect((await op.depositAtAgent(deposit)).status).toBe("done");
      await setRule("deposit:agent", false);
      expect(await no(op.depositAtAgent({ ...deposit, key: key() }))).toContain("dépôts");
    } finally {
      await Promise.all([setRule("withdrawal:agent", true), setRule("deposit:agent", true)]);
      await db.update(wallets).set({ agentRulesAt: null }).where(eq(wallets.userId, PLAYER));
    }
  }, 60_000);
});
