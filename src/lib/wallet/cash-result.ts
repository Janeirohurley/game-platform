/**
 * The money of the site: what came in, what went out, what it earns or loses.
 *
 * The result is worked out twice from the same day by day facts: once with
 * what is owed to the players at both ends, once cause by cause. Both must be
 * equal, and the screen says so when they are not.
 */

import { and, desc, eq, gte, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { dayKey, ZONE_HOURS } from "@/lib/admin/format";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { cashEntries } from "@/lib/db/schema/cash";
import { withdrawalRequests } from "@/lib/db/schema/points";
import { profiles } from "@/lib/db/schema/profiles";
import { ledgerEntries, wallets, walletTransactions } from "@/lib/db/schema/wallet";
import { recordCash } from "./cash";
import type { CashKind } from "./cash-types";
import { SITE_ACCOUNT, toAmount } from "./ledger";
import { POINTS_CURRENCY } from "./points-types";
import { getWalletSettings } from "./settings";

/** « 2026-12-28 », in the zone of the site. Before the first line of cash: "", which sorts first. */
type Day = string;

export interface CashFacts {
  currency: string;
  /** What one point is bought back for today, in the smallest units. */
  price: number;
  openedAt: Date;
  /** Movements of points. `players`: into the wallets and the pots; `site`: into its account. */
  moves: { day: Day; cause: string | null; players: number; site: number }[];
  cash: { day: Day; kind: CashKind; currency: string; amount: number; lines: number }[];
  requests: {
    points: number;
    payoutMinor: number | null;
    payoutCurrency: string | null;
    opened: Day;
    /** Paid or refused. */
    closed: Day | null;
    refused: boolean;
  }[];
}

const add = <Row>(rows: Row[], value: (row: Row) => number) => rows.reduce((total, row) => total + value(row), 0);

/** What the request will pay. In another currency, it is left out of every sum. */
const payout = ({ currency, price }: CashFacts, request: CashFacts["requests"][number]) =>
  request.payoutCurrency !== null && request.payoutCurrency !== currency ? 0 : (request.payoutMinor ?? request.points * price);

/** What the players could take away at the end of the last day which `includes` accepts. */
function owed(facts: CashFacts, includes: (day: Day) => boolean): number {
  return (
    add(facts.moves.filter(({ day }) => includes(day)), ({ players }) => players) * facts.price +
    add(facts.requests.filter(({ opened, closed }) => includes(opened) && !(closed !== null && includes(closed))), (request) => payout(facts, request))
  );
}

/** The result from the start of `from` to the end of `to`: money in, minus money out, minus what is owed in more. */
export function cashResult(facts: CashFacts, from: Day, to: Day) {
  const ours = facts.cash.filter(({ currency }) => currency === facts.currency);
  const lines = ours.filter(({ day, kind }) => kind !== "opening" && day >= from && day <= to);
  const incoming = add(lines, ({ amount }) => Math.max(amount, 0));
  const outgoing = add(lines, ({ amount }) => Math.max(-amount, 0));
  const due = owed(facts, (day) => day <= to);
  return {
    incoming,
    outgoing,
    due,
    cash: add(ours.filter(({ day }) => day <= to), ({ amount }) => amount),
    result: toAmount(incoming - outgoing - (due - owed(facts, (day) => day < from))),
  };
}

/** The same result, cause by cause: never worked out from the total. */
export function cashCauses(facts: CashFacts, from: Day, to: Day) {
  const during = (day: Day | null) => day !== null && day >= from && day <= to;
  const money = (kind: CashKind) =>
    add(facts.cash.filter((line) => line.kind === kind && line.currency === facts.currency && during(line.day)), ({ amount }) => amount);
  const moved = (cause: string, side: "players" | "site") =>
    add(facts.moves.filter((move) => move.cause === cause && during(move.day)), (move) => move[side]) * facts.price;
  // A withdrawal keeps the price of the day it was asked: the difference with today's is won or lost.
  const oldPrice = (request: CashFacts["requests"][number]) => request.points * facts.price - payout(facts, request);
  return {
    sales: money("sale") - moved("sale", "players"),
    rake: moved("rake", "site"),
    gifts: 0 - moved("gift", "players"),
    expenses: money("expense"),
    // What an agent operation leaves to the site, less the commissions, and the cash given at the office.
    agents: money("agent") - moved("agent", "players") - moved("commission", "players") - moved("agent_cash", "players"),
    others:
      money("income") -
      moved("correction", "players") +
      add(facts.requests.filter(({ opened }) => during(opened)), oldPrice) -
      add(facts.requests.filter(({ refused, closed }) => refused && during(closed)), oldPrice),
  };
}

/** `periode` in the address: this month when it is absent. */
export const CASH_PERIODS = ["week", "all"] as const;

/** The first day of a period, never before the first line of cash. */
export function firstDay(period: (typeof CASH_PERIODS)[number] | undefined, openedAt: Date, now = new Date()): Day {
  const opened = dayKey(openedAt);
  const wanted =
    period === "all" ? opened : period === "week" ? dayKey(new Date(now.getTime() - 6 * 86_400_000)) : `${dayKey(now).slice(0, 8)}01`;
  return wanted > opened ? wanted : opened;
}

/** The result added up at the end of each day. shortcut: reads all the facts again for each day, to change after some years. */
export function dailyResults(facts: CashFacts, from: Day, to: Day): { day: Day; result: number }[] {
  const days = [];
  for (let at = Date.parse(from); at <= Date.parse(to); at += 86_400_000) {
    const day = new Date(at).toISOString().slice(0, 10);
    days.push({ day, result: cashResult(facts, from, day).result });
  }
  return days;
}

const dayOf = (column: typeof cashEntries.createdAt | typeof ledgerEntries.createdAt) =>
  sql<Day>`to_char(${column} + ${sql.raw(`interval '${ZONE_HOURS} hours'`)}, 'YYYY-MM-DD')`;

/**
 * Everything the result needs, seen at one moment. Null: the money already
 * there was not written yet.
 * shortcut: adds up the whole ledger, like the points of the site.
 */
export async function readCashFacts(): Promise<CashFacts | null> {
  const { currency, sellMinorPerPoint } = await getWalletSettings();
  return db.transaction(
    async (tx) => {
      const [opening] = await tx.select({ at: cashEntries.createdAt }).from(cashEntries).where(eq(cashEntries.kind, "opening"));
      if (!opening) return null;
      const { type, metadata } = walletTransactions;
      const moves = await tx
        .select({
          day: sql<Day>`case when ${gte(ledgerEntries.createdAt, opening.at)} then ${dayOf(ledgerEntries.createdAt)} else '' end`,
          cause: sql<string | null>`case
            when ${type} = 'payout' then 'rake'
            when ${type} <> 'adjustment' then null
            when ${metadata}->>'referralId' is not null then 'gift'
            when ${metadata}->>'kind' = 'account_deleted' then 'correction'
            else ${metadata}->>'kind' end`,
          players: sql`coalesce(sum(${ledgerEntries.amountMinor}) filter (where ${ledgerEntries.walletId} is not null or ${ledgerEntries.account} like 'escrow:%'), 0)::text`.mapWith(toAmount),
          site: sql`coalesce(sum(${ledgerEntries.amountMinor}) filter (where ${eq(ledgerEntries.account, SITE_ACCOUNT)}), 0)::text`.mapWith(toAmount),
        })
        .from(ledgerEntries)
        .innerJoin(walletTransactions, eq(walletTransactions.id, ledgerEntries.transactionId))
        .where(eq(ledgerEntries.currency, POINTS_CURRENCY))
        .groupBy(sql`1, 2`);
      const cash = await tx
        .select({
          day: dayOf(cashEntries.createdAt),
          kind: cashEntries.kind,
          currency: cashEntries.currency,
          amount: sql`sum(${cashEntries.amountMinor})::text`.mapWith(toAmount),
          lines: sql<number>`count(*)::int`,
        })
        .from(cashEntries)
        .where(gte(cashEntries.createdAt, opening.at))
        .groupBy(sql`1, 2, 3`);
      const requests = await tx
        .select()
        .from(withdrawalRequests)
        .where(
          and(
            eq(withdrawalRequests.currency, POINTS_CURRENCY),
            or(
              inArray(withdrawalRequests.status, ["pending", "approved"]),
              gte(withdrawalRequests.createdAt, opening.at),
              gte(withdrawalRequests.paidAt, opening.at),
              gte(withdrawalRequests.decidedAt, opening.at),
            ),
          ),
        );
      const day = (date: Date) => (date < opening.at ? "" : dayKey(date));
      return {
        currency,
        price: sellMinorPerPoint,
        openedAt: opening.at,
        moves,
        cash,
        requests: requests.map((row) => {
          const refused = row.status === "rejected";
          const closedAt = refused ? row.decidedAt : row.status === "paid" ? row.paidAt : null;
          return {
            points: row.amountMinor,
            payoutMinor: row.payoutMinor,
            payoutCurrency: row.payoutCurrency,
            opened: day(row.createdAt),
            closed: closedAt && day(closedAt),
            refused,
          };
        }),
      };
    },
    { isolationLevel: "repeatable read", accessMode: "read only" },
  );
}

/** The lines since the day `from`, the last one first, each with the cash after it. */
export async function listCash({ openedAt, currency }: CashFacts, from: Day, slice?: { page: number; pageSize: number }) {
  const admin = alias(user, "admin");
  const lines = db
    .select({
      id: cashEntries.id,
      kind: cashEntries.kind,
      at: cashEntries.createdAt,
      amount: cashEntries.amountMinor,
      currency: cashEntries.currency,
      reason: cashEntries.reason,
      day: dayOf(cashEntries.createdAt).as("day"),
      after: sql`coalesce(sum(${cashEntries.amountMinor}) filter (where ${eq(cashEntries.currency, currency)}) over (order by ${cashEntries.createdAt}, ${cashEntries.kind} <> 'opening', ${cashEntries.id}), 0)::text`
        .mapWith(toAmount)
        .as("after"),
      order: sql<number>`row_number() over (order by ${cashEntries.createdAt}, ${cashEntries.kind} <> 'opening', ${cashEntries.id})`.as("line_order"),
      points: sql<number | null>`coalesce(${withdrawalRequests.amountMinor}, ${walletTransactions.netAmount})::float8`.as("points"),
      name: sql<string | null>`coalesce(${profiles.username}, ${user.name})`.as("player_name"),
      admin: sql<string | null>`${admin.name}`.as("admin_name"),
    })
    .from(cashEntries)
    .leftJoin(walletTransactions, eq(walletTransactions.id, cashEntries.transactionId))
    .leftJoin(wallets, eq(wallets.id, walletTransactions.walletId))
    .leftJoin(withdrawalRequests, eq(withdrawalRequests.id, cashEntries.withdrawalRequestId))
    .leftJoin(user, sql`${user.id} = coalesce(${withdrawalRequests.userId}, ${wallets.userId})`)
    .leftJoin(profiles, eq(profiles.userId, user.id))
    .leftJoin(admin, eq(admin.id, cashEntries.adminId))
    .where(gte(cashEntries.createdAt, openedAt))
    .as("lines");
  const query = db.select().from(lines).where(gte(lines.day, from)).orderBy(desc(lines.order)).$dynamic();
  return slice ? query.limit(slice.pageSize).offset((slice.page - 1) * slice.pageSize) : query;
}

export type CashRow = Awaited<ReturnType<typeof listCash>>[number];

/** « Vente à Aline », « Retrait payé à Kevin », or what the admin wrote. */
export function cashTitle({ kind, name, reason }: Pick<CashRow, "kind" | "name" | "reason">): string {
  if (kind === "opening") return "Argent déjà en caisse au départ";
  if (kind === "agent") return `Argent donné à ${name ?? "un agent"}`;
  if (kind !== "sale" && kind !== "withdrawal") return reason;
  return `${kind === "sale" ? "Vente" : "Retrait payé"}${name ? ` à ${name}` : ""}`;
}

export const CASH_KIND_LABELS: Record<CashKind, string> = {
  opening: "argent de départ",
  sale: "vente",
  withdrawal: "retrait payé",
  expense: "dépense",
  income: "autre entrée",
  agent: "argent donné à un agent",
};

/** The money already there, once for good. False: it was written before. */
export async function openCash(input: { amountMinor: number; currency: string; adminId: string }): Promise<boolean> {
  return db.transaction(async (tx) => {
    // Two clicks: the second waits, then finds the line of the first.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('cash:opening'))`);
    if (await isCashOpen(tx)) return false;
    return recordCash(tx, { ...input, kind: "opening", reason: "Argent déjà en caisse", idempotencyKey: "opening" });
  });
}

export async function isCashOpen(tx: Pick<typeof db, "select"> = db): Promise<boolean> {
  const rows = await tx.select({ id: cashEntries.id }).from(cashEntries).where(eq(cashEntries.kind, "opening"));
  return rows.length > 0;
}
