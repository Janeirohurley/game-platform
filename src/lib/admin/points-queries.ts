/**
 * Admin read models for the manual points layer.
 *
 * Balances are ALWAYS summed live from `ledger_entries` — there is no
 * cached balance column to drift. Reads never lock and never mutate.
 * Robots receive no points: one is listed only while it holds old ones, to take them back.
 */

import { and, count, desc, eq, isNull, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { profiles } from "@/lib/db/schema/profiles";
import { ledgerEntries, wallets } from "@/lib/db/schema/wallet";
import { toAmount } from "@/lib/wallet/ledger";
import { POINTS_CURRENCY } from "@/lib/wallet/points-types";
import { pointPrices, type PointRates } from "@/lib/wallet/prices";
import { sumWithdrawals } from "@/lib/wallet/withdrawal-requests";
import { withdrawalTotals } from "./withdrawal-totals";
import { contains, type Slice } from "./queries";

export interface UserBalanceRow {
  userId: string;
  email: string;
  image: string | null;
  isBot: boolean;
  /** The tag, else the name of the account. */
  name: string;
  balanceMinor: number;
}

const BALANCE = sql<string>`coalesce(sum(${ledgerEntries.amountMinor}), 0)::bigint`;

const HOLDS_POINTS = sql`(select sum(l.amount_minor) from wallets w join ledger_entries l on l.wallet_id = w.id where w.user_id = ${user.id} and w.currency = ${POINTS_CURRENCY}) > 0`;

/** One page of players with their live balance (0 when no wallet yet), the richest first. */
export async function listUsersWithBalance(options: Slice & { search: string }) {
  const { search, page, pageSize } = options;
  const where = and(
    or(eq(user.isBot, false), HOLDS_POINTS),
    isNull(user.deletedAt),
    search
      ? or(contains(user.email, search), contains(user.name, search), contains(profiles.username, search))
      : undefined,
  );

  const rows = await db
    .select({
      userId: user.id,
      email: user.email,
      image: user.image,
      isBot: user.isBot,
      name: user.name,
      gamerTag: profiles.username,
      balance: BALANCE,
    })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .leftJoin(wallets, and(eq(wallets.userId, user.id), eq(wallets.currency, POINTS_CURRENCY)))
    .leftJoin(ledgerEntries, eq(ledgerEntries.walletId, wallets.id))
    .where(where)
    .groupBy(user.id, profiles.username)
    .orderBy(desc(BALANCE), user.id)
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const [{ total }] = await db
    .select({ total: count() })
    .from(user)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(where);

  return {
    total,
    rows: rows.map(
      ({ gamerTag, balance, name, ...row }): UserBalanceRow => ({
        ...row,
        name: gamerTag ?? name,
        balanceMinor: toAmount(balance),
      }),
    ),
  };
}

/** One user's point balance (0 when the wallet does not exist yet). */
export async function getUserBalance(userId: string): Promise<number> {
  const [row] = await db
    .select({ total: BALANCE })
    .from(ledgerEntries)
    .innerJoin(wallets, eq(wallets.id, ledgerEntries.walletId))
    .where(and(eq(wallets.userId, userId), eq(wallets.currency, POINTS_CURRENCY)));
  return toAmount(row?.total ?? 0);
}

/** What the players hold, and what is still to handle in the withdrawals. */
export async function getPointsOverview(settings: PointRates) {
  const balances = db
    .select({ balance: BALANCE.as("balance") })
    .from(ledgerEntries)
    .innerJoin(wallets, eq(wallets.id, ledgerEntries.walletId))
    .where(eq(wallets.currency, POINTS_CURRENCY))
    .groupBy(wallets.id)
    .as("balances");
  const [held] = await db
    .select({
      points: sql<string>`coalesce(sum(${balances.balance}), 0)::bigint`,
      wallets: sql<number>`(count(*) filter (where ${balances.balance} > 0))::int`,
    })
    .from(balances);

  return {
    points: toAmount(held.points),
    wallets: held.wallets,
    withdrawals: withdrawalTotals(await sumWithdrawals(), settings),
    prices: pointPrices(settings),
  };
}
