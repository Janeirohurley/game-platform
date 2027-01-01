/**
 * Wallet read model — server-side queries for the wallet UI and the
 * API routes (same discipline as lib/profile/queries.ts: reads live
 * here, never in components).
 *
 * Every list is paginated SQL-side; every balance is derived from the
 * ledger at read time (lib/wallet/ledger.ts).
 */

import { and, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { matchStakeHolds, matchStakes } from "@/lib/db/schema/match-stakes";
import {
  ledgerEntries,
  walletTransactions,
  wallets,
} from "@/lib/db/schema/wallet";
import type { TransactionFilter } from "@/lib/validation/wallet";
import { getBalanceMinor, getLedgerForTransaction } from "./ledger";
import { getGiftMinor } from "./gifts";
import { defaultWalletCurrency } from "./currencies";
import { ensureWallet, type WalletRow } from "./wallet";
import type { TransactionRow } from "./engine";

export interface WalletOverview {
  wallet: WalletRow;
  balanceMinor: number;
  /** The part which can be played but not withdrawn. */
  giftMinor: number;
}

/** The user's wallet for the default currency, created on first view. */
export async function getWalletOverview(
  userId: string,
  currency?: string,
): Promise<WalletOverview> {
  const wallet = await ensureWallet(userId, currency ?? defaultWalletCurrency());
  const [balanceMinor, giftMinor] = await Promise.all([getBalanceMinor(wallet.id), getGiftMinor(wallet.id)]);
  return { wallet, balanceMinor, giftMinor };
}

/**
 * A transaction row plus the wallet's OWN ledger delta for it. The
 * delta is the source of truth for direction: a `payout` or a stake
 * `refund` CREDIT the wallet while a deposit `refund` DEBITS it, so
 * the sign can never be inferred from `type` alone.
 */
export type TransactionListRow = TransactionRow & {
  walletDeltaMinor: number;
  /** The paid match this movement belongs to. */
  match?: PaidMovement;
};

export interface PaidMovement {
  gameId: string;
  /** Whose table it was; null when it was the player's own. */
  hostName: string | null;
  /** The others who paid and did not leave before the start. */
  others: string[];
  /** Why an entry came back. */
  reason: string | null;
  /** The match has not started: this entry can still come back. */
  kept: boolean;
}

/** Tells which match each movement of a page belongs to, in three reads. */
async function describeMatches(
  userId: string,
  rows: TransactionRow[],
): Promise<Map<string, PaidMovement>> {
  const about = new Map(
    rows.flatMap((row) => {
      const data = (row.metadata ?? {}) as Record<string, string | undefined>;
      // `hostId` or a reason or a place: only the paid matches write them.
      return data.stakeId && data.gameId ? [[row.id, data] as const] : [];
    }),
  );
  const stakeIds = [...new Set([...about.values()].map((data) => data.stakeId!))];
  if (stakeIds.length === 0) return new Map();

  const hostIds = [...about.values()].flatMap(({ hostId }) => (hostId ? [hostId] : []));
  const [holds, hosts] = await Promise.all([
    db
      .select({
        stakeId: matchStakeHolds.matchStakeId,
        userId: matchStakeHolds.userId,
        holdStatus: matchStakeHolds.status,
        status: matchStakes.status,
        winnerUserId: matchStakes.winnerUserId,
        name: user.name,
      })
      .from(matchStakeHolds)
      .innerJoin(matchStakes, eq(matchStakes.id, matchStakeHolds.matchStakeId))
      .innerJoin(user, eq(user.id, matchStakeHolds.userId))
      .where(inArray(matchStakeHolds.matchStakeId, stakeIds))
      .orderBy(user.name),
    hostIds.length === 0
      ? []
      : db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, hostIds)),
  ]);

  return new Map(
    [...about].map(([id, data]) => {
      const table = holds.filter(({ stakeId }) => stakeId === data.stakeId);
      const mine = table.find((hold) => hold.userId === userId);
      return [
        id,
        {
          gameId: data.gameId!,
          hostName:
            data.hostId && data.hostId !== userId
              ? (hosts.find((host) => host.id === data.hostId)?.name ?? null)
              : null,
          others: table
            .filter(
              (hold) =>
                hold.userId !== userId &&
                // In a match that was won, « released » means gone before it.
                (hold.holdStatus !== "released" || !hold.winnerUserId),
            )
            .map(({ name }) => name),
          reason: data.reason ?? null,
          kept: mine?.status === "open" && mine.holdStatus === "held",
        },
      ];
    }),
  );
}

export interface TransactionListResult {
  rows: TransactionListRow[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/** One page of a user's transactions, newest first, with filters. */
export async function listTransactionsForUser(
  userId: string,
  filter: TransactionFilter,
): Promise<TransactionListResult> {
  const conditions = [
    eq(wallets.userId, userId),
  ];
  // Points bought outside the app are credited by an administrator, as an
  // adjustment: the player finds them with the added points.
  const credited = sql`${walletTransactions.metadata}->>'direction' = 'credit'`;
  const atAgent = sql`${walletTransactions.metadata}->>'kind' = 'agent'`;
  if (filter.type === "deposit") {
    conditions.push(
      or(
        eq(walletTransactions.type, "deposit"),
        and(eq(walletTransactions.type, "adjustment"), credited),
      )!,
    );
  } else if (filter.type === "withdrawal") {
    conditions.push(or(eq(walletTransactions.type, "withdrawal"), and(atAgent, sql`(${credited}) is not true`))!);
  } else if (filter.type) {
    conditions.push(eq(walletTransactions.type, filter.type));
    if (filter.type === "adjustment") {
      conditions.push(sql`(${credited}) is not true and (${atAgent}) is not true`);
    }
  }
  if (filter.status) conditions.push(eq(walletTransactions.status, filter.status));
  // The fictional tokens of the games never mix with the points.
  conditions.push(
    eq(walletTransactions.currency, filter.currency ?? defaultWalletCurrency()),
  );
  if (filter.search) {
    const needle = `%${filter.search}%`;
    conditions.push(
      or(
        ilike(walletTransactions.id, needle),
        ilike(walletTransactions.idempotencyKey, needle),
      )!,
    );
  }
  const where = and(...conditions);

  const [totalRows, rows] = await Promise.all([
    db
      .select({ value: count() })
      .from(walletTransactions)
      .innerJoin(wallets, eq(walletTransactions.walletId, wallets.id))
      .where(where),
    db
      .select({
        tx: walletTransactions,
        walletDeltaMinor: sql<number>`coalesce((
          select sum(${ledgerEntries.amountMinor})
          from ${ledgerEntries}
          where ${ledgerEntries.transactionId} = ${walletTransactions.id}
            and ${ledgerEntries.walletId} = ${walletTransactions.walletId}
        ), 0)::bigint`,
      })
      .from(walletTransactions)
      .innerJoin(wallets, eq(walletTransactions.walletId, wallets.id))
      .where(where)
      .orderBy(desc(walletTransactions.createdAt))
      .limit(filter.pageSize)
      .offset((filter.page - 1) * filter.pageSize),
  ]);

  const total = totalRows[0]?.value ?? 0;
  const matches = await describeMatches(
    userId,
    rows.map(({ tx }) => tx),
  );
  return {
    rows: rows.map((row) => ({
      ...row.tx,
      walletDeltaMinor: Number(row.walletDeltaMinor),
      match: matches.get(row.tx.id),
    })),
    total,
    page: filter.page,
    pageSize: filter.pageSize,
    totalPages: Math.max(1, Math.ceil(total / filter.pageSize)),
  };
}

export interface TransactionDetail {
  transaction: TransactionRow;
  /** Ledger legs of this transaction (double-entry audit trail). */
  ledger: Awaited<ReturnType<typeof getLedgerForTransaction>>;
}

/** Full detail for the OWNER (ownership enforced via the wallet join). */
export async function getTransactionDetailForUser(
  userId: string,
  transactionId: string,
): Promise<TransactionDetail | null> {
  const rows = await db
    .select({ tx: walletTransactions })
    .from(walletTransactions)
    .innerJoin(wallets, eq(walletTransactions.walletId, wallets.id))
    .where(
      and(
        eq(walletTransactions.id, transactionId),
        eq(wallets.userId, userId),
      ),
    )
    .limit(1);
  if (!rows[0]) return null;

  const ledger = await getLedgerForTransaction(transactionId);
  return { transaction: rows[0].tx, ledger };
}
