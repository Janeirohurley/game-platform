import { count, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { referrals, referralSettings } from "@/lib/db/schema/referrals";
import type { DbTx } from "@/lib/wallet/engine";

const ID = "default";

export interface ReferralSettings {
  open: boolean;
  inviterAmount: number | null;
  friendAmount: number | null;
  maxPaid: number | null;
  unlimited: boolean;
}

export type CompleteSettings = ReferralSettings & {
  inviterAmount: number;
  friendAmount: number;
};

const EMPTY: ReferralSettings = {
  open: false,
  inviterAmount: null,
  friendAmount: null,
  maxPaid: null,
  unlimited: false,
};

/** Every choice is made, and at least one of the two receives something. */
export function isComplete(settings: ReferralSettings): settings is CompleteSettings {
  const { inviterAmount, friendAmount, maxPaid, unlimited } = settings;
  return (
    inviterAmount !== null &&
    friendAmount !== null &&
    inviterAmount + friendAmount > 0 &&
    (unlimited || maxPaid !== null)
  );
}

/** Reads without writing: no row means that nothing was chosen. */
export async function getReferralSettings(executor: DbTx | typeof db = db) {
  const [row] = await executor.select().from(referralSettings).where(eq(referralSettings.id, ID));
  return row ?? { ...EMPTY, updatedBy: null, updatedAt: null };
}

/** What a friend is promised. Nothing while the referral is closed. */
export async function friendGift(): Promise<number> {
  const { open, friendAmount } = await getReferralSettings();
  return (open && friendAmount) || 0;
}

export async function saveReferralSettings(values: ReferralSettings, updatedBy: string) {
  // A gift is always in points; the database asks for it in writing.
  const row = { ...values, unit: "points" as const, maxPaid: values.unlimited ? null : values.maxPaid, updatedBy, updatedAt: new Date() };
  await db
    .insert(referralSettings)
    .values({ id: ID, ...row })
    .onConflictDoUpdate({ target: referralSettings.id, set: row });
}

/** The numbers of the admin page. */
export async function countReferrals() {
  const [row] = await db
    .select({ linked: count(), done: count(referrals.qualifiedAt), paid: count(sql`case when ${referrals.inviterAmount} + ${referrals.friendAmount} > 0 then 1 end`) })
    .from(referrals);
  return row;
}
