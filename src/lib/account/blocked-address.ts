/** The address of an excluded account, kept as a fingerprint nobody can read back. */
import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { blockedAddresses } from "@/lib/db/schema/account-file";

/** Changing BETTER_AUTH_SECRET forgets every blocked address. */
export function addressFingerprint(email: string): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is missing");
  return createHmac("sha256", secret).update(`blocked-address:${email.trim().toLowerCase()}`).digest("hex");
}

/** The excluded account which had this address, if any. */
export async function blockedBy(email: string): Promise<string | null> {
  const [row] = await db
    .select({ userId: blockedAddresses.userId })
    .from(blockedAddresses)
    .where(eq(blockedAddresses.fingerprint, addressFingerprint(email)));
  return row?.userId ?? null;
}
