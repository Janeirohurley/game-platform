import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth";
import { wallets, walletTransactions } from "./wallet";
import {
  DEPOSIT_STATUSES,
  MAX_RATE_VALUE,
  WITHDRAWAL_REQUEST_STATUS_SQL,
} from "../../wallet/points-types";

/**
 * Manual points layer — the replacement for the provider/payment rail.
 *
 *  - `wallet_settings` holds the SINGLE tariff row (`id = 'default'`):
 *    how many points one currency unit buys, how much money one point
 *    is worth on withdrawal, the minimum withdrawal and the stake
 *    bounds. Tariffs are data, never hard-coded.
 *  - `withdrawal_requests` is the admin queue. The points are debited
 *    from the ledger the moment the request is created (see
 *    `lib/wallet/withdrawal-requests.ts`), so the balance shown to the
 *    user is always the spendable one. A rejection posts the inverse
 *    movement; a payment only advances the status.
 */

export const walletSettings = pgTable(
  "wallet_settings",
  {
    /** Always `default` — enforced by the CHECK below. */
    id: text("id").primaryKey(),

    /** Currency the two rates are expressed in (display only). */
    currency: text("currency").notNull().default("BIF"),

    /**
     * The old purchase rate, points per ONE major unit. Kept as it was,
     * no longer read nor written: `buy_minor_per_point` replaces it.
     */
    buyPointsPerUnit: integer("buy_points_per_unit").notNull().default(100),

    /** `currency` minor units ONE point costs. Null: no price chosen yet. */
    buyMinorPerPoint: integer("buy_minor_per_point"),

    /** `currency` minor units paid per ONE point on withdrawal. */
    sellMinorPerPoint: integer("sell_minor_per_point").notNull().default(10),

    /** Minimum amount a user may request to withdraw. */
    minWithdrawalPoints: bigint("min_withdrawal_points", { mode: "number" })
      .notNull()
      .default(1000),

    /** Stake bounds advertised to the game rooms. */
    minStakePoints: bigint("min_stake_points", { mode: "number" })
      .notNull()
      .default(10),
    maxStakePoints: bigint("max_stake_points", { mode: "number" })
      .notNull()
      .default(100_000),

    /** Free-form instructions shown on the "buy points" screen. */
    contactInstructions: text("contact_instructions").notNull().default(""),

    /**
     * Paid matches. Closed until an administrator opens them; null means
     * « not chosen yet », and the site cannot open while one is missing.
     */
    paidOpen: boolean("paid_open").notNull().default(false),
    paidCurrencies: text("paid_currencies", {
      enum: ["points", "points_tokens"],
    }),
    paidRakeBps: integer("paid_rake_bps"),
    paidReturnSeconds: integer("paid_return_seconds"),
    /** The ready-made prices offered to whoever opens a table. */
    paidQuickPrices: bigint("paid_quick_prices", { mode: "number" }).array(),

    /** « Budget bas » at this number of points or under. Null: no warning. */
    budgetAlertPoints: bigint("budget_alert_points", { mode: "number" }),

    /** What an administrator closed (see lib/site-rules.ts). Empty: all is open. */
    closed: text("closed").array().notNull().default([]),

    updatedBy: text("updated_by"),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    check("wallet_settings_singleton", sql`${table.id} = 'default'`),
    check(
      "wallet_settings_currency_format",
      sql`char_length(${table.currency}) = 3`,
    ),
    check(
      "wallet_settings_buy_rate_valid",
      sql`${table.buyPointsPerUnit} > 0 and ${table.buyPointsPerUnit} <= ${sql.raw(String(MAX_RATE_VALUE))}`,
    ),
    check(
      "wallet_settings_buy_price_valid",
      sql`${table.buyMinorPerPoint} > 0 and ${table.buyMinorPerPoint} <= ${sql.raw(String(MAX_RATE_VALUE))}`,
    ),
    check(
      "wallet_settings_sell_rate_valid",
      sql`${table.sellMinorPerPoint} > 0 and ${table.sellMinorPerPoint} <= ${sql.raw(String(MAX_RATE_VALUE))}`,
    ),
    check(
      "wallet_settings_min_withdrawal_positive",
      sql`${table.minWithdrawalPoints} > 0`,
    ),
    check("wallet_settings_budget_alert_valid", sql`${table.budgetAlertPoints} >= 0`),
    check("wallet_settings_min_stake_positive", sql`${table.minStakePoints} > 0`),
    check(
      "wallet_settings_max_stake_valid",
      sql`${table.maxStakePoints} >= ${table.minStakePoints}`,
    ),
    check(
      "wallet_settings_paid_valid",
      sql`${table.paidCurrencies} in ('points', 'points_tokens') and ${table.paidRakeBps} >= 0 and ${table.paidRakeBps} < 10000 and ${table.paidReturnSeconds} in (30, 120)`,
    ),
    check(
      "wallet_settings_paid_open_complete",
      sql`not ${table.paidOpen} or (${table.paidCurrencies} is not null and ${table.paidRakeBps} is not null and ${table.paidReturnSeconds} is not null)`,
    ),
  ],
);

export const withdrawalRequests = pgTable(
  "withdrawal_requests",
  {
    id: text("id").primaryKey(),

    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),

    walletId: text("wallet_id")
      .notNull()
      .references(() => wallets.id, { onDelete: "cascade" }),

    /** Points requested — debited at creation. */
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("PTS"),

    /**
     * What the user receives, fixed when the request is sent: a new tariff
     * never changes it. Null on the requests older than these columns.
     */
    payoutMinor: bigint("payout_minor", { mode: "number" }),
    payoutCurrency: text("payout_currency"),

    status: text("status").notNull().default("pending"),

    /**
     * Client idempotency key (namespaced per user when written). A
     * retried request returns the SAME row instead of debiting twice.
     */
    idempotencyKey: text("idempotency_key").notNull(),

    /** Optional note from the user (payment destination, reference…). */
    userNote: text("user_note"),
    /** Mandatory reason when an administrator rejects. */
    adminNote: text("admin_note"),

    /** The debit movement created with the request (append-only). */
    debitTransactionId: text("debit_transaction_id").references(
      () => walletTransactions.id,
      { onDelete: "set null" },
    ),
    /** The compensating movement posted on rejection. */
    refundTransactionId: text("refund_transaction_id").references(
      () => walletTransactions.id,
      { onDelete: "set null" },
    ),

    /** Administrator who approved/rejected/paid (user.id, no FK on purpose). */
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at"),
    paidAt: timestamp("paid_at"),

    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("withdrawal_requests_idem_uq").on(table.idempotencyKey),
    index("withdrawal_requests_user_idx").on(table.userId, table.createdAt),
    index("withdrawal_requests_status_idx").on(table.status, table.createdAt),
    check("withdrawal_requests_amount_positive", sql`${table.amountMinor} > 0`),
    check(
      "withdrawal_requests_currency_format",
      sql`char_length(${table.currency}) = 3`,
    ),
    check(
      "withdrawal_requests_payout_valid",
      sql`(${table.payoutMinor} is null and ${table.payoutCurrency} is null) or (${table.payoutMinor} is not null and ${table.payoutCurrency} is not null and ${table.payoutMinor} > 0 and char_length(${table.payoutCurrency}) = 3)`,
    ),
    check(
      "withdrawal_requests_status_valid",
      sql`${table.status} in (${sql.raw(WITHDRAWAL_REQUEST_STATUS_SQL)})`,
    ),
  ],
);

/**
 * « J'ai payé »: a player paid outside the site and waits for the points.
 * Price and points are fixed when it is sent; the points only move once an
 * administrator saw the money.
 */
export const depositRequests = pgTable(
  "deposit_requests",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),

    /** Points to receive. */
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    /** What the player says they paid, in the smallest units. */
    moneyMinor: bigint("money_minor", { mode: "number" }).notNull(),
    moneyCurrency: text("money_currency").notNull(),

    /** The one of the payment, in capitals and without spaces. */
    reference: text("reference").notNull(),
    /** The number that paid. Erased with the account. */
    payerNumber: text("payer_number"),

    status: text("status", { enum: DEPOSIT_STATUSES }).notNull().default("pending"),
    idempotencyKey: text("idempotency_key").notNull(),

    /** Mandatory reason of a refusal, read by the player. */
    adminNote: text("admin_note"),
    transactionId: text("transaction_id").references(() => walletTransactions.id, { onDelete: "set null" }),
    /** Administrator who answered (user.id, no FK on purpose). */
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("deposit_requests_idem_uq").on(table.idempotencyKey),
    // One payment buys once. A refused or cancelled one can be sent again.
    uniqueIndex("deposit_requests_reference_uq")
      .on(table.reference)
      .where(sql`${table.status} in ('pending', 'received')`),
    index("deposit_requests_user_idx").on(table.userId, table.createdAt),
    index("deposit_requests_status_idx").on(table.status, table.createdAt),
    check("deposit_requests_amounts_positive", sql`${table.amountMinor} > 0 and ${table.moneyMinor} > 0`),
    check("deposit_requests_currency_format", sql`char_length(${table.moneyCurrency}) = 3`),
    check(
      "deposit_requests_status_valid",
      sql`${table.status} in (${sql.raw(DEPOSIT_STATUSES.map((status) => `'${status}'`).join(", "))})`,
    ),
  ],
);
