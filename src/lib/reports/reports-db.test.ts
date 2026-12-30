/**
 * Reports against the local database: who can report whom, how often, and
 * which table is believed. Creates its own accounts and removes them.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq, inArray, like } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { matchStakeHolds, matchStakes } from "@/lib/db/schema/match-stakes";
import { gameMatches } from "@/lib/db/schema/profiles";
import { reports } from "@/lib/db/schema/reports";
import {
  canBeReported,
  closeAsDisabled,
  countOpenReports,
  createReport,
  dismissReport,
  listReports,
  noteRoom,
  reportedPlayer,
  type LiveRoom,
} from "./reports";

const local = /@(127\.0\.0\.1|localhost)[:/]/.test(process.env.DATABASE_URL ?? "");
const suite = local ? describe : describe.skip;
const RUN = `trep${randomUUID().slice(0, 6)}`;

let number = 0;
async function account(options: Partial<typeof user.$inferInsert> = {}) {
  const id = `${RUN}-${++number}`;
  await db.insert(user).values({ id, name: id, email: `${id}@test.invalid`, ...options });
  return id;
}

const send = (reporterId: string, reportedId: string, more: { reason?: string; text?: string } = {}) =>
  createReport({ reporterId, reportedId, reason: "cheating", text: "", ...more });
const made = async (...args: Parameters<typeof send>) => {
  const result = await send(...args);
  if ("error" in result) throw new Error(result.error);
  return result.id;
};
const read = async (id: string) => (await db.select().from(reports).where(eq(reports.id, id)))[0];
const refusal = async (result: ReturnType<typeof send>) => {
  const value = await result;
  return "error" in value ? value.error : null;
};

suite("reports (local database)", () => {
  afterAll(async () => {
    await db.delete(matchStakes).where(like(matchStakes.roomId, `${RUN}%`));
    // Their reports and matches go with the accounts.
    await db.delete(user).where(like(user.id, `${RUN}%`));
  });

  test("one open report against the same person, again once it is closed", async () => {
    const [a, b, admin] = [await account(), await account(), await account()];
    const id = await made(a, b, { text: "  il triche  " });
    expect(await read(id)).toMatchObject({ status: "open", text: "il triche", roomId: null, gameId: null });
    expect(await refusal(send(a, b))).toContain("déjà signalé");
    expect(await dismissReport(id, admin)).toBe(true);
    expect(await dismissReport(id, admin)).toBe(false);
    expect(await read(id)).toMatchObject({ status: "closed", decision: "dismissed", decidedBy: admin });
    expect(await refusal(send(a, b))).toBeNull();
  });

  test("not yourself, not a robot, not a missing or a deleted account", async () => {
    const a = await account();
    expect(await refusal(send(a, a))).toContain("toi-même");
    for (const other of [await account({ isBot: true }), await account({ deletedAt: new Date() }), `${RUN}-nobody`]) {
      expect(await canBeReported(other)).toBe(false);
      expect(await refusal(send(a, other))).toBe("Ce joueur ne peut pas être signalé.");
    }
  });

  test("a banned account reports nobody, until its ban is over", async () => {
    const b = await account();
    expect(await refusal(send(await account({ banned: true }), b))).toContain("Ton compte");
    expect(await refusal(send(await account({ banned: true, banExpires: new Date(0) }), b))).toBeNull();
  });

  test("a known reason, a text for « Autre chose », 500 characters", async () => {
    const [a, b] = [await account(), await account()];
    expect(await refusal(send(a, b, { reason: "nope" }))).toBe("Choisis une raison.");
    expect(await refusal(send(a, b, { reason: "other", text: "  " }))).toBe("Écris ce qui s’est passé.");
    expect(await refusal(send(a, b, { text: "x".repeat(501) }))).toContain("500");
    expect(await refusal(send(a, b, { reason: "other", text: "x".repeat(500) }))).toBeNull();
  });

  test("five a day, even sent together; the ones of before do not count", async () => {
    const a = await account();
    const others = await Promise.all(Array.from({ length: 9 }, () => account()));
    const old = await made(a, others[8]);
    await db.update(reports).set({ createdAt: new Date(Date.now() - 2 * 86_400_000) }).where(eq(reports.id, old));

    const refused = (await Promise.all(others.slice(0, 8).map((other) => refusal(send(a, other))))).filter(Boolean);
    expect(refused).toHaveLength(3);
    expect(refused[0]).toContain("5 signalements");
    expect(await db.$count(reports, eq(reports.reporterId, a))).toBe(6);
  });

  test("two sent together against the same person make one", async () => {
    const [a, b] = [await account(), await account()];
    const results = await Promise.all([refusal(send(a, b)), refusal(send(a, b))]);
    expect(results.filter((error) => error === null)).toHaveLength(1);
    expect(results.find(Boolean)).toContain("déjà signalé");
  });

  test("a table is kept only when both sat there", async () => {
    const [a, b, c] = [await account(), await account(), await account()];
    const line = (roomId: string, userId: string) => ({ id: randomUUID(), roomId, userId, gameId: "ludo", outcome: "win" });
    const [finished, paid, open] = [`${RUN}-fin`, `${RUN}-paid`, `${RUN}-open`];
    await db.insert(gameMatches).values([line(finished, a), line(finished, b)]);
    await db.insert(matchStakes).values({ id: paid, roomId: paid, gameId: "chess", currency: "PTS", stakeMinor: 5 });
    await db.insert(matchStakeHolds).values([a, b].map((userId) => ({ matchStakeId: paid, userId, amountMinor: 5 })));
    const live: LiveRoom[] = [{ roomId: open, gameId: "checkers", playerIds: [a, b] }];
    const rooms = async () => live;

    const good = await made(a, b);
    for (const [room, gameId] of [[finished, "ludo"], [paid, "chess"], [open, "checkers"]]) {
      await db.update(reports).set({ roomId: null, gameId: null }).where(eq(reports.id, good));
      await noteRoom(good, room, rooms);
      expect(await read(good)).toMatchObject({ roomId: room, gameId });
    }
    const wrong = await made(a, c);
    for (const room of [finished, paid, open, "made-up"]) await noteRoom(wrong, room, rooms);
    expect(await read(wrong)).toMatchObject({ roomId: null, gameId: null });
  });

  test("the list counts different people, open first, and hides the reports about the reader", async () => {
    const [a, b, bad, admin] = [await account(), await account(), await account(), await account()];
    const before = await countOpenReports(admin);
    const first = await made(a, bad);
    await dismissReport(first, admin);
    const again = await made(a, bad);
    const second = await made(b, bad);
    const mine = await made(a, admin);
    expect((await countOpenReports(admin)) - before).toBe(2);

    const everything = { page: 1, pageSize: 10_000 };
    const { rows } = await listReports({ viewerId: admin, ...everything });
    expect(rows.find(({ id }) => id === second)).toMatchObject({ people: 2, reporterName: b, reported: { id: bad } });
    expect(rows.some(({ id }) => id === mine)).toBe(false);
    const states = rows.map(({ status }) => status);
    expect(states).toEqual(states.toSorted().reverse());
    const closed = await listReports({ viewerId: admin, status: "closed", ...everything });
    expect(closed.rows.some(({ id }) => id === first)).toBe(true);
    expect(closed.rows.every(({ status }) => status === "closed")).toBe(true);
    expect(closed.total).toBe(closed.rows.length);

    expect(await reportedPlayer(mine, admin)).toBeNull();
    expect(await dismissReport(mine, admin)).toBe(false);
    expect(await reportedPlayer(second, admin)).toBe(bad);
    await closeAsDisabled(bad, admin);
    const after = await db.select().from(reports).where(inArray(reports.id, [first, again, second]));
    expect(after.map(({ decision }) => decision).toSorted()).toEqual(["disabled", "disabled", "dismissed"]);
  });
});
