/**
 * Who may come in, against the local database: a disabled or excluded account
 * is refused before anything changes. Creates its own accounts. No mail is sent.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { asc, eq, like } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { blockedAddresses, connections } from "@/lib/db/schema/account-file";
import { account as credentials, session, user, verification } from "@/lib/db/schema/auth";
import { LEGAL } from "@/lib/legal";
import { addressFingerprint } from "./blocked-address";
import { dropOldConnections } from "./connections";

const local = /@(127\.0\.0\.1|localhost)[:/]/.test(process.env.DATABASE_URL ?? "");
const suite = local ? describe : describe.skip;
const RUN = `tgate${randomUUID().slice(0, 6)}`;
const PASSWORD = "Essai1234!";
const ASKED = new Date("2026-12-20T08:15:00Z");
let hash = "";

async function player(name: string, options: Partial<typeof user.$inferInsert> = {}) {
  const id = `${RUN}-${name}`;
  await db.insert(user).values({ id, name: id, email: `${id}@test.invalid`, emailVerified: true, ...options });
  await db.insert(credentials).values({ id, accountId: id, providerId: "credential", userId: id, password: hash, updatedAt: new Date() });
  return { id, email: `${id}@test.invalid` };
}
const enter = (email: string) =>
  auth.api.signInEmail({ body: { email, password: PASSWORD }, headers: new Headers({ "user-agent": "Essai", "x-forwarded-for": "203.0.113.24" }) })
    .then(() => "in", (error) => error.body?.code as string);
const askedAt = async (id: string) => (await db.select().from(user).where(eq(user.id, id)))[0].deletionRequestedAt;
const history = (id: string) =>
  db.select({ result: connections.result, ip: connections.ipAddress, device: connections.userAgent }).from(connections).where(eq(connections.userId, id)).orderBy(asc(connections.createdAt));

suite("session gate", () => {
  beforeAll(async () => {
    hash = await hashPassword(PASSWORD);
  });
  afterAll(async () => {
    await db.delete(user).where(like(user.id, `${RUN}%`));
    await db.delete(user).where(like(user.email, `${RUN}%`));
  });

  test("disabled and leaving: refused, and the date does not move", async () => {
    const { id, email } = await player("off", { banned: true, deletionRequestedAt: ASKED });
    expect(await enter(email)).toBe("BANNED_USER");
    expect(await askedAt(id)).toEqual(ASKED);
    expect(await history(id)).toEqual([{ result: "refused", ip: "203.0.113.24", device: "Essai" }]);
  });

  test("leaving, or a ban which is over: comes in and keeps the account", async () => {
    const { id, email } = await player("back", { banned: true, banExpires: new Date(Date.now() - 1000), deletionRequestedAt: ASKED });
    expect(await enter(email)).toBe("in");
    expect(await askedAt(id)).toBeNull();
    expect((await history(id)).map(({ result }) => result)).toEqual(["in"]);
  });

  test("excluded: refused even without a ban", async () => {
    const { id, email } = await player("out", { excludedAt: new Date(), deletionRequestedAt: ASKED });
    expect(await enter(email)).toBe("BANNED_USER");
    expect(await askedAt(id)).toEqual(ASKED);
    expect(await db.$count(session, eq(session.userId, id))).toBe(0);
  });

  test("excluded: the links it already had do not open the door", async () => {
    const { id, email } = await player("links", { excludedAt: new Date() });
    const token = randomUUID();
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    const expiresAt = new Date(Date.now() + 60_000);
    await db.insert(verification).values([
      { id: randomUUID(), identifier: `magic-link:${Buffer.from(digest).toString("base64url")}`, value: JSON.stringify({ type: "magic-link", email }), expiresAt },
      { id: randomUUID(), identifier: `reset-password:${token}`, value: id, expiresAt },
    ]);
    const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
    const back = await auth.handler(new Request(`${base}/api/auth/magic-link/verify?token=${token}&callbackURL=%2Fgames`));
    expect(back.headers.getSetCookie().some((cookie) => cookie.includes("session_token=") && !cookie.includes("Max-Age=0"))).toBe(false);

    // The password can change, the door stays shut.
    await auth.api.resetPassword({ body: { newPassword: PASSWORD, token } });
    expect(await enter(email)).toBe("BANNED_USER");
    expect(await db.$count(session, eq(session.userId, id))).toBe(0);
  });

  test("a blocked address cannot sign up, and the answer is the one of a used address", async () => {
    const { id, email } = await player("used", { excludedAt: new Date() });
    const gone = `${RUN}-Gone@test.invalid`;
    await db.insert(blockedAddresses).values({ fingerprint: addressFingerprint(` ${gone.toUpperCase()} `), userId: id });
    const signUp = (address: string) =>
      auth.api.signUpEmail({ body: { email: address, password: PASSWORD, name: `x${randomUUID().slice(0, 8)}` }, headers: new Headers() });
    const [blocked, used] = [await signUp(gone), await signUp(email)];
    expect(blocked.token).toBeNull();
    expect(Object.keys(blocked.user).sort()).toEqual(Object.keys(used.user).sort());
    expect(await db.$count(user, eq(user.email, gone.toLowerCase()))).toBe(0);
    await Bun.sleep(50);
    expect((await history(id)).map(({ result }) => result)).toEqual(["signup", "signup"]);
  });

  test("old lines go, not the ones of an excluded account", async () => {
    const old = new Date(Date.now() - (LEGAL.connectionDays + 1) * 86_400_000);
    const plain = await player("old");
    const out = await player("oldout", { excludedAt: new Date() });
    for (const { id } of [plain, out]) {
      await db.insert(connections).values([{ id: randomUUID(), userId: id, result: "in", createdAt: old }, { id: randomUUID(), userId: id, result: "in" }]);
    }
    await dropOldConnections();
    expect((await history(plain.id)).length).toBe(1);
    expect((await history(out.id)).length).toBe(2);
  });
});
