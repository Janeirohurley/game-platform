/**
 * The second lock of the administration: 6 digits read in an app on a phone
 * (TOTP, RFC 6238), asked at the door of /admin whatever the way in was.
 */
import { createHmac, randomBytes } from "node:crypto";
import { symmetricDecrypt, symmetricEncrypt } from "better-auth/crypto";
import { eq } from "drizzle-orm";

import { afterWrong, CodeError, refuseLocked, RIGHT } from "@/lib/account/code-guard";
import { same, sign } from "@/lib/account/secret-code";
import { db } from "@/lib/db";
import { adminCodes } from "@/lib/db/schema/codes";

const STEP_MS = 30_000;
const SETUP_MS = 30 * 60_000;
export const DOOR_COOKIE = "code-admin";
export const DOOR_SECONDS = 12 * 60 * 60;

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** Base32, what the apps read. */
export function toLetters(bytes: Uint8Array): string {
  const bits = [...bytes].map((byte) => byte.toString(2).padStart(8, "0")).join("");
  return (bits.match(/.{1,5}/g) ?? []).map((five) => LETTERS[parseInt(five.padEnd(5, "0"), 2)]).join("");
}

export function digitsAt(secret: Uint8Array, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", secret).update(counter).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** The half-minute of these digits: now, or one before or after for a phone a little wrong. */
function stepOf(secret: Uint8Array, digits: string, after = 0): number | null {
  const now = Math.floor(Date.now() / STEP_MS);
  return [now - 1, now, now + 1].find((step) => step > after && same(digitsAt(secret, step), digits)) ?? null;
}

const key = () => {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not defined");
  return secret;
};
const encrypt = (data: string) => symmetricEncrypt({ key: key(), data });
const decrypt = (data: string) => symmetricDecrypt({ key: key(), data });

const tidy = (typed: string) => typed.replace(/[\s-]/g, "").toUpperCase();
const recoveryHash = (userId: string, code: string) => sign(`admin-recovery:${userId}:${tidy(code)}`);

export async function adminCodeOf(userId: string) {
  const [row] = await db.select().from(adminCodes).where(eq(adminCodes.userId, userId));
  return row;
}

/** Runs one try on the row of this admin. The count of the tries stays when it is refused. */
async function attempt(userId: string, test: (row: typeof adminCodes.$inferSelect) => Promise<{ lastStep?: number } | null>): Promise<Date> {
  const result = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(adminCodes).where(eq(adminCodes.userId, userId)).for("update");
    if (!row) throw new CodeError("Ajoute d’abord le code dans ton téléphone.");
    refuseLocked(row);
    const right = await test(row);
    const wrong = right ? null : afterWrong(row);
    await tx.update(adminCodes).set(wrong?.kept ?? { ...RIGHT, ...right }).where(eq(adminCodes.userId, userId));
    return wrong?.error ?? row.confirmedAt;
  });
  if (result instanceof Error) throw result;
  return result;
}

/** Throws a CodeError, unless these are the digits of now, never used before. */
export const checkAdminCode = (userId: string, digits: string) =>
  attempt(userId, async (row) => {
    const step = stepOf(Buffer.from(await decrypt(row.secret), "hex"), digits, row.lastStep);
    return step ? { lastStep: step } : null;
  });

type Setup = { userId: string; secret: string; recovery: string; replaces: number | null; end: number };

/**
 * A new secret for the app. Nothing is written until the app shows the right
 * digits: `setup` comes back then, encrypted. An admin who already has a
 * phone needs the code on paper.
 */
export async function startAdminCode(userId: string, email: string, recovery?: string) {
  const row = await adminCodeOf(userId);
  if (row) {
    if (!recovery) throw new CodeError("Tu as déjà un téléphone. Écris ton code de secours.");
    await attempt(userId, async (current) => (same(current.recovery, recoveryHash(userId, recovery)) ? {} : null));
  }
  const bytes = randomBytes(20);
  const letters = toLetters(bytes);
  const setup: Setup = {
    userId,
    secret: bytes.toString("hex"),
    recovery: toLetters(randomBytes(10)).match(/.{4}/g)!.join("-"),
    replaces: row?.confirmedAt.getTime() ?? null,
    end: Date.now() + SETUP_MS,
  };
  return {
    setup: await encrypt(JSON.stringify(setup)),
    letters: letters.match(/.{4}/g)!.join(" "),
    uri: `otpauth://totp/${encodeURIComponent(`Game Arena:${email}`)}?secret=${letters}&issuer=${encodeURIComponent("Game Arena")}`,
  };
}

/** The app works: it is written down. The code on paper is given here, once. */
export async function confirmAdminCode(userId: string, sealed: string, digits: string) {
  const setup: Setup | null = await decrypt(sealed).then(JSON.parse).catch(() => null);
  const late = new CodeError("Cette page est trop ancienne. Recommence.");
  if (!setup || setup.userId !== userId || !(setup.end > Date.now())) throw late;
  const step = stepOf(Buffer.from(setup.secret, "hex"), digits);
  if (!step) throw new CodeError("Ce ne sont pas les bons chiffres. Lis ceux de maintenant.");

  const kept = {
    secret: await encrypt(setup.secret),
    confirmedAt: new Date(),
    lastStep: step,
    recovery: recoveryHash(userId, setup.recovery),
    ...RIGHT,
  };
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(adminCodes).where(eq(adminCodes.userId, userId)).for("update");
    if ((row?.confirmedAt.getTime() ?? null) !== setup.replaces) throw late;
    const written = row
      ? await tx.update(adminCodes).set(kept).where(eq(adminCodes.userId, userId)).returning({ id: adminCodes.userId })
      : await tx.insert(adminCodes).values({ userId, ...kept }).onConflictDoNothing().returning({ id: adminCodes.userId });
    if (!written.length) throw late;
  });
  return { recovery: setup.recovery, confirmedAt: kept.confirmedAt };
}

// ---------------------------------------------------------------------------
// The door, open for this session only
// ---------------------------------------------------------------------------

type Visitor = { user: { id: string }; session: { id: string } };
const doorOf = ({ user, session }: Visitor, confirmedAt: Date, end: string) =>
  `${end}.${sign(`admin-door:${user.id}:${session.id}:${confirmedAt.getTime()}:${end}`)}`;

export const openDoor = (visitor: Visitor, confirmedAt: Date) => doorOf(visitor, confirmedAt, String(Date.now() + DOOR_SECONDS * 1000));

export async function doorIsOpen(visitor: Visitor, cookie: string | undefined): Promise<boolean> {
  const end = cookie?.split(".")[0];
  if (!cookie || !(Number(end) > Date.now())) return false;
  const row = await adminCodeOf(visitor.user.id);
  return row !== undefined && same(cookie, doorOf(visitor, row.confirmedAt, end!));
}
