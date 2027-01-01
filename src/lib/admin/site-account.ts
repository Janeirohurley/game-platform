import "server-only";

import { and, desc, eq, gte, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { matchStakes } from "@/lib/db/schema/match-stakes";
import { profiles } from "@/lib/db/schema/profiles";
import { ledgerEntries, wallets, walletTransactions } from "@/lib/db/schema/wallet";
import { getBudget } from "@/lib/wallet/budget";
import { SITE_ACCOUNT, WITHDRAWALS_ACCOUNT } from "@/lib/wallet/ledger";
import { POINTS_CURRENCY } from "@/lib/wallet/points-types";
import { getWalletSettings } from "@/lib/wallet/settings";
import { startOfDay } from "./format";
import type { Slice } from "./queries";

/** What moves the account of the site. */
export const SITE_KINDS = ["rake", "sale", "gift", "withdrawal", "agent", "recharge", "correction", "deleted"] as const;
export type SiteKind = (typeof SITE_KINDS)[number];

const { metadata, type } = walletTransactions;
const { account, amountMinor } = ledgerEntries;

/** Whatever has no name of its own is a correction, so that the kinds always add up to the account. */
const KIND = sql<SiteKind>`case
  when ${type} = 'payout' then 'rake'
  when ${type} = 'recharge' then 'recharge'
  when ${type} = 'withdrawal_paid' then 'withdrawal'
  when ${metadata}->>'kind' = 'sale' then 'sale'
  when ${metadata}->>'kind' = 'gift' or ${metadata}->>'referralId' is not null then 'gift'
  when ${metadata}->>'kind' in ('agent', 'commission', 'agent_cash') then 'agent'
  when ${metadata}->>'kind' = 'account_deleted' then 'deleted'
  else 'correction' end`;

/**
 * Where every point came from, where it is now, and what moved the account of
 * the site, read at one moment in the ledger. Only a recharge writes outside
 * now: the other lines outside are older than the budget.
 * shortcut: adds up the whole ledger, to be kept in a table when it holds
 * millions of lines.
 */
export async function getPointsSources() {
  // Outside the site, the sign is the other way round. A refused withdrawal
  // came back as a refund, and the opening took back the ones still waiting:
  // withdrawals less, not points added.
  const place = sql<string>`case
    when ${eq(account, SITE_ACCOUNT)} then 'site'
    when ${eq(account, WITHDRAWALS_ACCOUNT)} then 'waiting'
    when ${ledgerEntries.walletId} is not null then 'players'
    when ${account} like 'escrow:%' then 'pots'
    when ${account} not like 'external:%' then 'unknown'
    when ${type} = 'recharge' then 'recharged'
    when ${account} = 'external:referral' then 'gifts'
    when ${amountMinor} > 0 or ${type} in ('refund', 'opening') then 'out'
    else 'added' end`;
  const kind = sql<SiteKind | null>`case when ${eq(account, SITE_ACCOUNT)} then ${KIND} end`;
  const today = gte(ledgerEntries.createdAt, startOfDay(0));
  const rows = await db
    .select({
      place,
      kind,
      count: sql<number>`count(*)::int`,
      total: sql<number>`sum(${amountMinor})::float8`,
      inToday: sql<number>`coalesce(sum(${amountMinor}) filter (where ${amountMinor} > 0 and ${today}), 0)::float8`,
      outToday: sql<number>`coalesce(-sum(${amountMinor}) filter (where ${amountMinor} < 0 and ${today}), 0)::float8`,
    })
    .from(ledgerEntries)
    .innerJoin(walletTransactions, eq(walletTransactions.id, ledgerEntries.transactionId))
    .where(eq(ledgerEntries.currency, POINTS_CURRENCY))
    .groupBy(sql`1`, sql`2`);

  const at = (name: string) => rows.filter((row) => row.place === name);
  const sum = (name: string) => at(name).reduce((all, { total }) => all + total, 0);
  const moves = at("site");
  const kinds = Object.fromEntries(
    SITE_KINDS.map((name) => {
      const row = moves.find((move) => move.kind === name);
      return [name, { count: row?.count ?? 0, total: row?.total ?? 0 }];
    }),
  ) as Record<SiteKind, { count: number; total: number }>;

  // « 0 - »: never the « −0 » of a minus in front of nothing.
  const [recharged, added, gifts] = ["recharged", "added", "gifts"].map((name) => 0 - sum(name));
  const [out, players, pots, waiting, site] = ["out", "players", "pots", "waiting", "site"].map(sum);
  const from = recharged + added + gifts - out;
  const now = players + pots + waiting + site;
  return {
    recharged, added, gifts, out, from,
    players, pots, waiting, site, now,
    gap: from - now,
    kinds,
    inToday: moves.reduce((all, row) => all + row.inToday, 0),
    outToday: moves.reduce((all, row) => all + row.outToday, 0),
  };
}

/** The movements of the account of the site, the last one first. */
export async function listSiteEntries({ page, pageSize, kind }: Slice & { kind?: SiteKind }) {
  // The account after each line counts every line, also the ones a filter hides.
  const lines = db
    .select({
      id: ledgerEntries.id,
      transactionId: ledgerEntries.transactionId,
      at: ledgerEntries.createdAt,
      amount: sql<number>`${amountMinor}::float8`.as("amount"),
      balance: sql<number>`(sum(${amountMinor}) over (order by ${ledgerEntries.createdAt}, ${ledgerEntries.id}))::float8`.as("balance"),
      kind: KIND.as("kind"),
      referral: sql<boolean>`${metadata}->>'referralId' is not null`.as("referral"),
      stakeId: sql<string | null>`${metadata}->>'stakeId'`.as("stake_id"),
      ownerId: sql<string | null>`coalesce(${wallets.userId}, ${metadata}->>'userId')`.as("owner_id"),
    })
    .from(ledgerEntries)
    .innerJoin(walletTransactions, eq(walletTransactions.id, ledgerEntries.transactionId))
    .leftJoin(wallets, eq(wallets.id, walletTransactions.walletId))
    .where(and(eq(account, SITE_ACCOUNT), eq(ledgerEntries.currency, POINTS_CURRENCY)))
    .as("lines");
  return db
    .select({
      id: lines.id,
      transactionId: lines.transactionId,
      at: lines.at,
      amount: lines.amount,
      balance: lines.balance,
      kind: lines.kind,
      referral: lines.referral,
      name: sql<string | null>`coalesce(${profiles.username}, ${user.name})`,
      gameId: matchStakes.gameId,
      pot: matchStakes.potMinor,
      rakeBps: matchStakes.rakeBps,
      matchId: matchStakes.id,
      number: sql<number>`(
        select count(*) from match_stakes n
        where n.return_seconds is not null
          and (n.created_at, n.id) <= ("match_stakes"."created_at", "match_stakes"."id")
      )::int`,
    })
    .from(lines)
    .leftJoin(matchStakes, eq(matchStakes.id, lines.stakeId))
    .leftJoin(user, eq(user.id, lines.ownerId))
    .leftJoin(profiles, eq(profiles.userId, lines.ownerId))
    .where(kind && eq(lines.kind, kind))
    .orderBy(desc(lines.at), desc(lines.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
}

export interface BudgetState {
  /** What the site can still sell or give. */
  site: number;
  /** The number of the warning; null: none chosen. */
  low: number | null;
}

export async function getBudgetState(): Promise<BudgetState> {
  const [site, { budgetAlertPoints }] = await Promise.all([getBudget(), getWalletSettings()]);
  return { site, low: budgetAlertPoints };
}

/** An empty budget always warns: every sale is refused. */
export const isBudgetLow = ({ site, low }: BudgetState) => site <= (low ?? 0);
