import { sql } from "drizzle-orm";
import { bigint, check, index, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import { CASH_KINDS } from "../../wallet/cash-types";
import { withdrawalRequests } from "./points";
import { walletTransactions } from "./wallet";

/**
 * The money of the site, one line for each entry or exit. Lines are only
 * added: a mistake is put right by another line.
 */
export const cashEntries = pgTable(
  "cash_entries",
  {
    id: text("id").primaryKey(),
    kind: text("kind", { enum: CASH_KINDS }).notNull(),
    /** Smallest units of the currency. Positive: money came in. */
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull(),
    reason: text("reason").notNull(),
    /** user.id, no key on purpose: a line outlives an account. */
    adminId: text("admin_id").notNull(),
    /** The same click twice writes one line. */
    idempotencyKey: text("idempotency_key").notNull(),
    transactionId: text("transaction_id").references(() => walletTransactions.id, { onDelete: "set null" }),
    withdrawalRequestId: text("withdrawal_request_id").references(() => withdrawalRequests.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("cash_entries_idem_uq").on(table.idempotencyKey),
    uniqueIndex("cash_entries_transaction_uq").on(table.transactionId),
    uniqueIndex("cash_entries_withdrawal_uq").on(table.withdrawalRequestId),
    uniqueIndex("cash_entries_opening_uq").on(table.kind).where(sql`${table.kind} = 'opening'`),
    index("cash_entries_created_idx").on(table.createdAt),
    check("cash_entries_currency_format", sql`char_length(${table.currency}) = 3`),
    check(
      "cash_entries_amount_valid",
      sql`case ${table.kind}
        when 'opening' then ${table.amountMinor} >= 0
        when 'sale' then ${table.amountMinor} > 0
        when 'income' then ${table.amountMinor} > 0
        when 'withdrawal' then ${table.amountMinor} < 0
        when 'expense' then ${table.amountMinor} < 0
        when 'agent' then ${table.amountMinor} < 0
        else false end`,
    ),
  ],
);
