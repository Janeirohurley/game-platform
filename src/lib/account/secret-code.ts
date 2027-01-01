/** The code secret: 6 digits its owner types before their points leave. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { secretCodes } from "@/lib/db/schema/codes";
import { afterWrong, CodeError, refuseLocked, RIGHT } from "./code-guard";

const LINK_MS = 60 * 60_000;
export const NO_CODE = "Choisis d’abord ton code secret.";

export function sign(text: string): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not defined");
  return createHmac("sha256", secret).update(text).digest("hex");
}

export function same(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

/** A million codes are quickly tried on a stolen copy: without the secret of the server, they say nothing. */
const pepper = (userId: string, code: string) => sign(`secret-code:${userId}:${code}`);

/** 000000, 123456, 987654: the first ones a thief tries. */
export function tooSimple(code: string): boolean {
  const steps = [...code].slice(1).map((digit, index) => (Number(digit) - Number(code[index]) + 10) % 10);
  return steps.every((step) => step === steps[0]) && [0, 1, 9].includes(steps[0]);
}

async function rowOf(userId: string) {
  const [row] = await db.select().from(secretCodes).where(eq(secretCodes.userId, userId));
  return row;
}

export const hasSecretCode = async (userId: string) => (await rowOf(userId)) !== undefined;

/** Throws a CodeError, unless this is the code of this person. */
export async function checkSecretCode(userId: string, typed: string): Promise<void> {
  // The refusal is thrown after: the count of the tries must stay.
  const error = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(secretCodes).where(eq(secretCodes.userId, userId)).for("update");
    if (!row) throw new CodeError(NO_CODE);
    refuseLocked(row);
    const right = await verifyPassword({ hash: row.hash, password: pepper(userId, typed) });
    const wrong = right ? null : afterWrong(row);
    await tx.update(secretCodes).set(wrong?.kept ?? RIGHT).where(eq(secretCodes.userId, userId));
    return wrong?.error;
  });
  if (error) throw error;
}

/** The first time with nothing else; after that, with the old code or with the link of the mail. */
export async function chooseSecretCode(userId: string, code: string, proof: { old?: string; link?: string } = {}): Promise<void> {
  if (tooSimple(code)) throw new CodeError("Ce code est trop facile à deviner. Choisis-en un autre.");
  const row = await rowOf(userId);
  const kept = { hash: await hashPassword(pepper(userId, code)), chosenAt: new Date(), ...RIGHT };
  if (!row) {
    const made = await db.insert(secretCodes).values({ userId, ...kept }).onConflictDoNothing().returning({ userId: secretCodes.userId });
    if (!made.length) throw new CodeError("Tu as déjà un code secret.");
    return;
  }
  if (proof.link !== undefined) {
    if (!readLink(userId, row.chosenAt, proof.link)) throw new CodeError("Ce lien n’est plus valable. Demandes-en un autre.");
  } else {
    if (!proof.old) throw new CodeError("Tu as déjà un code secret.");
    await checkSecretCode(userId, proof.old);
  }
  await db.update(secretCodes).set(kept).where(eq(secretCodes.userId, userId));
}

const linkOf = (userId: string, chosenAt: Date, end: string) => `${end}.${sign(`secret-code-link:${userId}:${chosenAt.getTime()}:${end}`)}`;

/** What the mail carries. It dies after an hour, or as soon as the code changes. Null: there is no code to change. */
export async function createSecretCodeLink(userId: string): Promise<string | null> {
  const row = await rowOf(userId);
  return row ? linkOf(userId, row.chosenAt, String(Date.now() + LINK_MS)) : null;
}

function readLink(userId: string, chosenAt: Date, link: string): boolean {
  const end = link.split(".")[0];
  return Number(end) > Date.now() && same(link, linkOf(userId, chosenAt, end));
}
