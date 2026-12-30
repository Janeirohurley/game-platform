import "server-only";

import { aliasedTable, and, asc, count, desc, eq, ne, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { profiles } from "@/lib/db/schema/profiles";
import { ledgerEntries, wallets, walletTransactions } from "@/lib/db/schema/wallet";
import { OLD_TOKENS } from "@/lib/wallet/currencies";
import { SITE_ACCOUNT } from "@/lib/wallet/ledger";
import type { WalletTransactionStatus, WalletTransactionType } from "@/lib/wallet/constants";
import { contains, type Slice } from "./queries";

export interface MovementFilters {
  /** « deposit » also takes the points an administrator added. */
  type?: WalletTransactionType;
  status?: WalletTransactionStatus;
  search: string;
}

const MOVEMENT = {
  tx: walletTransactions,
  email: user.email,
  name: sql<string>`coalesce(${profiles.username}, ${user.name}, 'Compte du site')`,
  image: user.image,
  isBot: user.isBot,
  // The sign comes from what really moved: a refund adds or takes. Without a
  // wallet, it is what the account of the site received or gave.
  delta: sql<number>`coalesce((
    select sum(${ledgerEntries.amountMinor}) from ${ledgerEntries}
    where ${ledgerEntries.transactionId} = ${walletTransactions.id}
      and case when ${walletTransactions.walletId} is null then ${eq(ledgerEntries.account, SITE_ACCOUNT)}
        else ${ledgerEntries.walletId} = ${walletTransactions.walletId} end
  ), 0)::float8`,
  /** The number of its paid match, 0 for anything else. */
  matchNumber: sql<number>`(
    select count(*) from match_stakes s
    join match_stakes n on n.return_seconds is not null
      and (n.created_at, n.id) <= (s.created_at, s.id)
    where s.return_seconds is not null
      and s.id = "wallet_transactions"."metadata"->>'stakeId'
  )::int`,
};

/** The old free tokens moved nothing that counts. */
const POINTS = ne(walletTransactions.currency, OLD_TOKENS);

/** Every movement of points, the last one first; those of the site have no wallet. */
export async function listTransactionsAdmin(options: Slice & MovementFilters) {
  const { type, status, search } = options;
  const credited = sql`${walletTransactions.metadata}->>'direction' = 'credit'`;
  const where = and(
    POINTS,
    type === "deposit"
      ? or(eq(walletTransactions.type, "deposit"), and(eq(walletTransactions.type, "adjustment"), credited))
      : type && eq(walletTransactions.type, type),
    type === "adjustment" ? sql`(${credited}) is not true` : undefined,
    status && eq(walletTransactions.status, status),
    search
      ? or(
          contains(walletTransactions.id, search),
          contains(walletTransactions.idempotencyKey, search),
          sql`${walletTransactions.metadata}->>'stakeId' = ${search}`,
          contains(user.email, search),
          contains(user.name, search),
          contains(profiles.username, search),
        )
      : undefined,
  );

  const [{ total }] = await db
    .select({ total: count() })
    .from(walletTransactions)
    .leftJoin(wallets, eq(walletTransactions.walletId, wallets.id))
    .leftJoin(user, eq(wallets.userId, user.id))
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(where);
  const rows = await db
    .select(MOVEMENT)
    .from(walletTransactions)
    .leftJoin(wallets, eq(walletTransactions.walletId, wallets.id))
    .leftJoin(user, eq(wallets.userId, user.id))
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(where)
    .orderBy(desc(walletTransactions.createdAt), walletTransactions.id)
    .limit(options.pageSize)
    .offset((options.page - 1) * options.pageSize);
  return { rows, total };
}

export type AdminMovement = Awaited<ReturnType<typeof listTransactionsAdmin>>["rows"][number];

/** One movement, its owner, and every line it wrote in the ledger. */
export async function getTransactionDetailAdmin(id: string) {
  const [movement] = await db
    .select(MOVEMENT)
    .from(walletTransactions)
    .leftJoin(wallets, eq(walletTransactions.walletId, wallets.id))
    .leftJoin(user, eq(wallets.userId, user.id))
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .where(and(eq(walletTransactions.id, id), POINTS))
    .limit(1);
  if (!movement) return null;

  const owner = aliasedTable(user, "owner");
  const ledger = await db
    .select({
      id: ledgerEntries.id,
      account: ledgerEntries.account,
      amountMinor: ledgerEntries.amountMinor,
      name: sql<string | null>`coalesce(${profiles.username}, ${owner.name})`,
    })
    .from(ledgerEntries)
    .leftJoin(wallets, eq(wallets.id, ledgerEntries.walletId))
    .leftJoin(owner, eq(owner.id, wallets.userId))
    .leftJoin(profiles, eq(profiles.userId, wallets.userId))
    .where(eq(ledgerEntries.transactionId, id))
    .orderBy(asc(ledgerEntries.createdAt), asc(ledgerEntries.amountMinor));

  return { ...movement, ledger };
}
