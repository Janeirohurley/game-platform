import "dotenv/config";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { matchResultsWaiting, matchStakes } from "@/lib/db/schema/match-stakes";
import { walletSettings } from "@/lib/db/schema/points";
import { wallets } from "@/lib/db/schema/wallet";

import { postInternalMovement } from "../engine";
import { getBalanceMinor, manualCreditPosting, manualDebitPosting } from "../ledger";
import { paidMatchActionSchema } from "@/lib/validation/wallet";
import { cancelHold, holdStake, refundForgottenStakes } from "../match-stakes";
import {
  checkPaidMatches,
  closeWaitingPaidMatches,
  enterPaidMatch,
  leavePaidMatch,
  openPaidMatch,
  settlePaidMatch,
  startPaidMatch,
  voidPaidMatch,
} from "../paid-matches";
import { getWalletSettings, updatePaidSettings, type WalletSettingsRow } from "../settings";
import { ensureWallet } from "../wallet";

const dbSuite = process.env.DATABASE_URL ? describe : describe.skip;
const RUN = randomUUID().slice(0, 8);
const id = (name: string) => `test-paid-${RUN}-${name}`;
const NAMES = ["aline", "toi", "kevin", "diane", "eric", "grace"] as const;
type Name = (typeof NAMES)[number];

let before: WalletSettingsRow;
const walletIds = {} as Record<Name, string>;

/** Rules chosen for the test only; the real ones are put back at the end. */
const rules = (over = {}) => ({
  paidOpen: true,
  paidRakeBps: 0,
  paidReturnSeconds: 30,
  paidQuickPrices: null,
  minStakePoints: 10,
  maxStakePoints: 100_000,
  updatedBy: "test",
  ...over,
});

async function setBalance(name: Name, amount: number) {
  const walletId = walletIds[name];
  const delta = amount - (await getBalanceMinor(walletId));
  if (delta === 0) return;
  const amountMinor = Math.abs(delta);
  await postInternalMovement({
    type: "adjustment",
    walletId,
    currency: "PTS",
    posting: (delta > 0 ? manualCreditPosting : manualDebitPosting)({ walletId, amountMinor }),
    idempotencyKey: `test:${randomUUID()}`,
  });
}
const balances = async (...names: Name[]) =>
  Promise.all(names.map((name) => getBalanceMinor(walletIds[name])));
const three = () => balances("aline", "toi", "kevin");
const pot = async (roomId: string) => {
  const [row] = await db.execute<{ total: string }>(
    sql`select coalesce(sum(amount_minor), 0)::text as total from ledger_entries where account = ${`escrow:${roomId}`}`,
  );
  return Number(row.total);
};
const state = async (roomId: string) =>
  (await db.select().from(matchStakes).where(eq(matchStakes.roomId, roomId)))[0];

/** One table, with the seats the game server would remember. */
function table(over: { split?: number[]; amount?: number; players?: number } = {}) {
  const roomId = `room-${RUN}-${randomUUID().slice(0, 8)}`;
  const { split = [100], amount = 100, players = 3 } = over;
  const seats = new Map<Name, string>();
  const seat = (name: Name) => {
    const seatId = randomUUID();
    seats.set(name, seatId);
    return { userId: id(name), seatId };
  };
  return {
    roomId,
    seats,
    open: (name: Name) =>
      openPaidMatch({
        roomId, gameId: "ludo", amount, split, players, seat: seat(name),
      }),
    enter: (name: Name, agreed = amount) =>
      enterPaidMatch({ roomId, amount: agreed, seat: seat(name), hostId: id("aline") }),
    leave: (name: Name) => leavePaidMatch({ roomId, seatId: seats.get(name)! }),
    start: () => startPaidMatch({ roomId, seatIds: [...seats.values()] }),
    /** Names in the order they finished; the others lost or left. */
    end: (ranking: Name[], others: Name[] = []) =>
      settlePaidMatch({
        roomId,
        outcomes: [
          ...ranking.map((name, index) => ({
            userId: id(name),
            outcome: index === 0 ? ("win" as const) : ("loss" as const),
            place: index + 1,
          })),
          ...others.map((name) => ({ userId: id(name), outcome: "loss" as const })),
        ],
      }),
    draw: (still: Name[], left: Name[] = []) =>
      settlePaidMatch({
        roomId,
        outcomes: [
          ...still.map((name) => ({ userId: id(name), outcome: "draw" as const, place: 1 })),
          ...left.map((name) => ({ userId: id(name), outcome: "loss" as const })),
        ],
      }),
  };
}
async function running(over?: Parameters<typeof table>[0], names: Name[] = ["aline", "toi", "kevin"]) {
  const match = table({ players: names.length, ...over });
  await match.open(names[0]);
  for (const name of names.slice(1)) await match.enter(name);
  await match.start();
  return match;
}
const refusal = (promise: Promise<unknown>) =>
  promise.then(
    () => "accepted",
    (error) => error.details?.reason ?? error.code,
  );
/** One after the other, then all at the same time. */
const tenTimes = async <T>(send: () => Promise<T>) => {
  const answers: T[] = [];
  for (let i = 0; i < 10; i++) answers.push(await send());
  answers.push(...(await Promise.all(Array.from({ length: 10 }, send))));
  return answers;
};

dbSuite("paid matches (database)", () => {
  beforeAll(async () => {
    before = await getWalletSettings();
    await db.insert(user).values(
      NAMES.map((name) => ({
        id: id(name),
        name,
        email: `${id(name)}@example.test`,
        emailVerified: true,
      })),
    );
    for (const name of NAMES) walletIds[name] = (await ensureWallet(id(name), "PTS")).id;
  });

  beforeEach(async () => {
    await updatePaidSettings(rules());
    // Nobody stays busy because an earlier test stopped half way.
    await db
      .update(matchStakes)
      .set({ status: "settled" })
      .where(sql`room_id like ${`room-${RUN}-%`} and status in ('open', 'playing')`);
    await setBalance("aline", 500);
    await setBalance("toi", 1_250);
    await setBalance("kevin", 300);
    for (const name of ["diane", "eric", "grace"] as const) await setBalance(name, 500);
  });

  afterAll(async () => {
    await updatePaidSettings({ ...before, updatedBy: before.updatedBy ?? "" });
    await db
      .update(walletSettings)
      .set({ paidCurrencies: before.paidCurrencies, updatedBy: before.updatedBy, updatedAt: before.updatedAt });
    const mine = sql`(select id from wallets where user_id like ${`test-paid-${RUN}-%`})`;
    await db.execute(sql`delete from match_stakes where room_id like ${`room-${RUN}-%`}`);
    await db.execute(sql`delete from match_results_waiting where room_id like ${`room-${RUN}-%`}`);
    await db.execute(sql`delete from admin_audit_log where details->>'roomId' like ${`room-${RUN}-%`}`);
    await db.execute(sql`delete from wallet_transactions where wallet_id in ${mine}`);
    await db.execute(sql`delete from wallets where user_id like ${`test-paid-${RUN}-%`}`);
    await db.execute(sql`delete from "user" where id like ${`test-paid-${RUN}-%`}`);
  });

  test("the example of the guide, step by step", async () => {
    const match = table();
    const step = async (expected: number[], inPot: number) => {
      expect(await three()).toEqual(expected);
      expect(await pot(match.roomId)).toBe(inPot);
      expect(expected.reduce((a, b) => a + b, inPot)).toBe(2_050);
    };
    await step([500, 1_250, 300], 0);
    expect(await match.open("aline")).toEqual({ rakeBps: 0, returnSeconds: 30 });
    await step([400, 1_250, 300], 100);
    await match.enter("toi");
    await step([400, 1_150, 300], 200);
    await match.enter("kevin");
    await step([400, 1_150, 200], 300);
    expect(await match.leave("kevin")).toEqual({ refunded: true });
    await step([400, 1_150, 300], 200);
    await match.enter("kevin");
    await match.start();
    await step([400, 1_150, 200], 300);
    expect(await match.end(["toi", "aline", "kevin"])).toEqual({
      late: false,
      payouts: [{ userId: id("toi"), amountMinor: 300 }],
    });
    await step([400, 1_450, 200], 0);
    expect((await state(match.roomId)).status).toBe("settled");
  });

  test("the other ends of the guide", async () => {
    const cases: [string, number[] | undefined, (m: ReturnType<typeof table>) => Promise<unknown>, number[]][] = [
      ["70 / 30", [70, 30], (m) => m.end(["toi", "aline", "kevin"]), [490, 1_360, 200]],
      ["draw", undefined, (m) => m.draw(["aline", "toi", "kevin"]), [500, 1_250, 300]],
      ["Kevin leaves, toi wins", undefined, async (m) => {
        expect(await m.leave("kevin")).toEqual({ refunded: false });
        return m.end(["toi", "aline"], ["kevin"]);
      }, [400, 1_450, 200]],
      ["Kevin leaves, then a draw", undefined, async (m) => {
        await m.leave("kevin");
        return m.draw(["aline", "toi"], ["kevin"]);
      }, [550, 1_300, 200]],
      ["the server crashes", undefined, (m) => voidPaidMatch(m.roomId, "outage"), [500, 1_250, 300]],
      ["everyone disconnected", undefined, (m) => m.end([], ["aline", "toi", "kevin"]), [500, 1_250, 300]],
      ["alone after the others left", [70, 30], (m) => m.end(["toi"], ["aline", "kevin"]), [400, 1_450, 200]],
    ];
    for (const [name, split, end, expected] of cases) {
      await setBalance("aline", 500);
      await setBalance("toi", 1_250);
      await setBalance("kevin", 300);
      const match = await running({ split });
      await end(match);
      expect([name, ...(await three())]).toEqual([name, ...expected]);
      expect(await pot(match.roomId)).toBe(0);
    }
  });

  test("rounding, the same place, six players, the part of the site", async () => {
    const small = await running({ amount: 33, split: [70, 30] });
    await small.end(["toi", "aline", "kevin"]);
    expect(await three()).toEqual([500 - 33 + 29, 1_250 - 33 + 70, 300 - 33]);

    await setBalance("aline", 500);
    await setBalance("kevin", 300);
    const six = await running({ split: [50, 30, 20] }, [...NAMES]);
    await six.end(["eric", "grace", "aline", "toi"], ["kevin", "diane"]);
    expect(await balances("eric", "grace", "aline")).toEqual([700, 580, 520]);
    expect(await pot(six.roomId)).toBe(0);

    await setBalance("toi", 1_250);
    await updatePaidSettings(rules({ paidRakeBps: 500 }));
    const shared = await running();
    // Frozen at the opening: this change is for the next tables.
    await updatePaidSettings(rules({ paidRakeBps: 1_000 }));
    await shared.end(["toi", "aline", "kevin"]);
    expect((await balances("toi"))[0]).toBe(1_150 + 285);
    expect(await pot(shared.roomId)).toBe(0);

    await setBalance("aline", 500);
    await setBalance("toi", 1_250);
    await setBalance("kevin", 300);
    const even = await running();
    await even.draw(["aline", "toi", "kevin"]);
    expect(await balances("aline", "toi")).toEqual([500, 1_250]);
  });

  test("the same message, ten times then ten at once: one movement", async () => {
    const match = table({ players: 2 });
    const seats = { aline: randomUUID(), toi: randomUUID() };
    const opened = await tenTimes(() =>
      openPaidMatch({
        roomId: match.roomId, gameId: "ludo", amount: 100,
        split: [100], players: 2, seat: { userId: id("aline"), seatId: seats.aline },
      }),
    );
    expect(new Set(opened.map((terms) => JSON.stringify(terms))).size).toBe(1);
    await tenTimes(() =>
      enterPaidMatch({
        roomId: match.roomId, amount: 100, hostId: id("aline"),
        seat: { userId: id("toi"), seatId: seats.toi },
      }),
    );
    expect(await balances("aline", "toi")).toEqual([400, 1_150]);
    expect(await pot(match.roomId)).toBe(200);

    const left = await tenTimes(() => leavePaidMatch({ roomId: match.roomId, seatId: seats.toi }));
    expect(left.every(({ refunded }) => refunded)).toBe(true);
    expect(await balances("aline", "toi")).toEqual([400, 1_250]);

    await match.enter("toi");
    await startPaidMatch({ roomId: match.roomId, seatIds: [seats.aline, match.seats.get("toi")!] });
    const ends = await tenTimes(() => match.end(["toi", "aline"]));
    expect(new Set(ends.map((end) => JSON.stringify(end))).size).toBe(1);
    expect(await balances("aline", "toi")).toEqual([400, 1_350]);
    expect(await pot(match.roomId)).toBe(0);
  });

  test("ten at once from the very first message", async () => {
    const match = table({ players: 2 });
    const all = <T>(send: () => Promise<T>) => Promise.all(Array.from({ length: 10 }, send));
    const seats = { aline: randomUUID(), toi: randomUUID() };
    // Ten identical openings race on the same new room: some may lose and be
    // told so, never pay twice.
    await Promise.allSettled(
      Array.from({ length: 10 }, () =>
        openPaidMatch({
          roomId: match.roomId, gameId: "ludo", amount: 100,
          split: [100], players: 2, seat: { userId: id("aline"), seatId: seats.aline },
        }),
      ),
    );
    await all(() =>
      enterPaidMatch({
        roomId: match.roomId, amount: 100, hostId: id("aline"),
        seat: { userId: id("toi"), seatId: seats.toi },
      }),
    );
    expect(await balances("aline", "toi")).toEqual([400, 1_150]);
    await startPaidMatch({ roomId: match.roomId, seatIds: Object.values(seats) });
    await all(() => match.end(["aline", "toi"]));
    expect(await balances("aline", "toi")).toEqual([600, 1_150]);
    expect(await pot(match.roomId)).toBe(0);
  });

  test("one balance cannot pay two tables at once", async () => {
    await setBalance("kevin", 100);
    const [one, two] = [table({ players: 2 }), table({ players: 2 })];
    await one.open("aline");
    await two.open("toi");
    const answers = await Promise.all([refusal(one.enter("kevin")), refusal(two.enter("kevin"))]);
    expect(answers.filter((answer) => answer === "accepted")).toHaveLength(1);
    expect((await balances("kevin"))[0]).toBe(0);
    expect((await pot(one.roomId)) + (await pot(two.roomId))).toBe(300);
  });

  test("leaving exactly when the match starts: given back or played, never both", async () => {
    for (let i = 0; i < 8; i++) {
      await setBalance("kevin", 300);
      const match = table({ players: 3 });
      await match.open("aline");
      await match.enter("toi");
      await match.enter("kevin");
      const [left, started] = await Promise.all([
        match.leave("kevin"),
        refusal(match.start()),
      ]);
      const [kevin] = await balances("kevin");
      expect(kevin).toBe(left.refunded ? 300 : 200);
      // The seat was given back first: this start is refused.
      expect(started).toBe(left.refunded ? "started" : "accepted");
      await voidPaidMatch(match.roomId, "outage");
      expect(await pot(match.roomId)).toBe(0);
    }
    // The room starts without Kevin while his departure is still on its way.
    const match = table({ players: 3 });
    await setBalance("kevin", 300);
    await match.open("aline");
    await match.enter("toi");
    await match.enter("kevin");
    const seatId = match.seats.get("kevin")!;
    match.seats.delete("kevin");
    await match.start();
    expect(await leavePaidMatch({ roomId: match.roomId, seatId })).toEqual({ refunded: true });
    expect((await balances("kevin"))[0]).toBe(300);
    await match.end(["aline", "toi"]);
    expect(await pot(match.roomId)).toBe(0);
  });

  test("never backwards: paid stays paid, given back stays given back", async () => {
    const paid = await running();
    await paid.end(["toi", "aline", "kevin"]);
    expect(await voidPaidMatch(paid.roomId, "admin")).toBe(false);
    expect(await paid.leave("aline")).toEqual({ refunded: false });
    expect(await three()).toEqual([400, 1_450, 200]);

    const back = await running();
    await voidPaidMatch(back.roomId, "outage");
    expect(await back.end(["toi", "aline", "kevin"])).toEqual({ late: true, payouts: [] });
    await back.end(["toi", "aline", "kevin"]);
    expect(await three()).toEqual([400, 1_450, 200]);
    const notes = await db.execute(
      sql`select 1 from admin_audit_log where action = 'paid.result.late' and details->>'roomId' = ${back.roomId}`,
    );
    expect(notes).toHaveLength(1);
  });

  test("the prices: whole points inside the limits, and the one agreed to", async () => {
    await setBalance("toi", 300_000);
    for (const [amount, answer] of [
      [9, "price"], [10, "accepted"], [100_000, "accepted"], [100_001, "price"],
      [10.5, "price"], [-100, "price"], [Number.NaN, "price"],
    ] as const) {
      const match = table({ amount, players: 2 });
      expect([amount, await refusal(match.open("toi"))]).toEqual([amount, answer]);
      await voidPaidMatch(match.roomId, "closed");
    }
    const match = table({ players: 2 });
    await match.open("aline");
    expect(await refusal(match.enter("toi", 10))).toBe("price");
    expect(await refusal(table({ split: [70, 30], players: 2 }).open("toi"))).toBe("split");
    // The only money: an old game server asking for tokens is not understood.
    const asked = { action: "open", roomId: "room", gameId: "ludo", amount: 100, split: [100], players: 2, userId: "toi", seatId: randomUUID() };
    expect(paidMatchActionSchema.safeParse({ ...asked, unit: "points" }).success).toBe(true);
    expect(paidMatchActionSchema.safeParse({ ...asked, unit: "tokens" }).success).toBe(false);
    await updatePaidSettings(rules({ maxStakePoints: 50 }));
    expect(await refusal(table().open("toi"))).toBe("price");
  });

  test("who may not play for points", async () => {
    const match = table({ players: 3 });
    await match.open("aline");
    const change = (values: Partial<typeof user.$inferInsert>) =>
      db.update(user).set(values).where(eq(user.id, id("kevin")));

    await change({ emailVerified: false });
    expect(await refusal(match.enter("kevin"))).toBe("account");
    await change({ emailVerified: true, isBot: true });
    expect(await refusal(match.enter("kevin"))).toBe("account");
    await change({ isBot: false, banned: true });
    expect(await refusal(match.enter("kevin"))).toBe("account");
    // A ban that is over counts no more.
    await change({ banned: true, banExpires: new Date(Date.now() - 86_400_000) });
    expect(await refusal(match.enter("kevin"))).toBe("accepted");
    await match.leave("kevin");
    await change({ banned: false, banExpires: null });

    await db.update(wallets).set({ status: "frozen" }).where(eq(wallets.id, walletIds.kevin));
    expect(await refusal(match.enter("kevin"))).toBe("forbidden");
    await db.update(wallets).set({ status: "active" }).where(eq(wallets.id, walletIds.kevin));

    await setBalance("kevin", 99);
    expect(await refusal(match.enter("kevin"))).toBe("insufficient_funds");
    expect(await refusal(table().open("aline"))).toBe("other-match");
    expect(await pot(match.roomId)).toBe(100);
  });

  test("someone frozen or gone during the match never blocks the others", async () => {
    const match = await running({ split: [70, 30] });
    await db.update(wallets).set({ status: "frozen" }).where(eq(wallets.id, walletIds.aline));
    await match.end(["toi", "aline", "kevin"]);
    await db.update(wallets).set({ status: "active" }).where(eq(wallets.id, walletIds.aline));
    expect(await three()).toEqual([490, 1_360, 200]);

    // Having left for good, Kevin may enter another table at once.
    const next = await running();
    await next.leave("kevin");
    expect(await refusal(table({ players: 2 }).open("kevin"))).toBe("accepted");
  });

  test("a false winner, someone who has not paid, a match not started: refused", async () => {
    const match = await running();
    expect(await refusal(match.end(["diane", "toi"]))).toBe("invalid_state");
    expect((await state(match.roomId)).payoutError).toBe("The winner has not paid.");
    expect(await pot(match.roomId)).toBe(300);
    // Unpaid among the losers: they simply get nothing.
    await match.end(["toi", "diane", "aline"], ["kevin"]);
    expect((await balances("diane"))[0]).toBe(500);
    expect((await state(match.roomId)).payoutError).toBeNull();
    expect(await pot(match.roomId)).toBe(0);

    const waiting = table();
    await waiting.open("aline");
    expect(await refusal(waiting.end(["aline"]))).toBe("invalid_state");
    // The browser cannot touch a paid match beside its table.
    expect(await refusal(cancelHold({ userId: id("aline"), roomId: waiting.roomId, idempotencyKey: "cancel-me-1" }))).toBe("invalid_state");
    expect(await refusal(holdStake({ userId: id("toi"), roomId: waiting.roomId, amountMinor: 100, currency: "PTS", idempotencyKey: "hold-me-1" }))).toBe("invalid_state");
    expect(await refusal(waiting.start())).toBe("split");
  });

  test("closing: the waiting tables give back, the running one goes on", async () => {
    const match = await running({ players: 2 }, ["aline", "toi"]);
    const waiting = table();
    await waiting.open("kevin");
    await updatePaidSettings(rules({ paidOpen: false }));
    await closeWaitingPaidMatches();
    expect((await balances("kevin"))[0]).toBe(300);
    expect((await state(waiting.roomId)).status).toBe("void");
    expect(await refusal(table().open("kevin"))).toBe("closed");
    await match.end(["toi", "aline"]);
    expect(await balances("aline", "toi")).toEqual([400, 1_350]);
  });

  test("cannot open while a choice is missing", async () => {
    for (const missing of ["paidRakeBps", "paidReturnSeconds"]) {
      expect(await refusal(updatePaidSettings(rules({ [missing]: null })))).toBe("invalid_state");
    }
    // Even past our own check, the database refuses.
    await expect(
      db.update(walletSettings).set({ paidOpen: true, paidRakeBps: null }).execute(),
    ).rejects.toThrow();
  });

  test("the check: result written, room gone, room alive, lost departure", async () => {
    const old = (roomId: string) =>
      db
        .update(matchStakes)
        .set({ createdAt: new Date(Date.now() - 3_600_000) })
        .where(eq(matchStakes.roomId, roomId));
    const match = await running();
    // Just opened: too early to say it is gone.
    await checkPaidMatches([]);
    expect((await state(match.roomId)).status).toBe("playing");
    await old(match.roomId);
    await checkPaidMatches([{ roomId: match.roomId, seatIds: [] }]);
    expect((await state(match.roomId)).status).toBe("playing");
    // Its result waits to be sent: it will be paid.
    await db.insert(matchResultsWaiting).values({ roomId: match.roomId, report: {} });
    await checkPaidMatches([]);
    expect((await state(match.roomId)).status).toBe("playing");
    await db.delete(matchResultsWaiting).where(eq(matchResultsWaiting.roomId, match.roomId));
    await checkPaidMatches([]);
    expect(await three()).toEqual([500, 1_250, 300]);
    expect(await checkPaidMatches([{ roomId: match.roomId, seatIds: [] }])).toEqual({
      close: [match.roomId],
    });

    const waiting = table();
    await waiting.open("aline");
    await waiting.enter("kevin");
    await db.execute(
      sql`update wallet_transactions set created_at = now() - interval '1 hour' where metadata->>'roomId' = ${waiting.roomId}`,
    );
    await checkPaidMatches([{ roomId: waiting.roomId, seatIds: [waiting.seats.get("aline")!] }]);
    expect(await balances("aline", "kevin")).toEqual([400, 300]);
  });

  test("twelve hours later, the last net gives back", async () => {
    const match = await running();
    await db
      .update(matchStakes)
      .set({ startedAt: new Date(Date.now() - 13 * 3_600_000) })
      .where(eq(matchStakes.roomId, match.roomId));
    await refundForgottenStakes(id("toi"));
    expect(await three()).toEqual([500, 1_250, 300]);
  });
});
