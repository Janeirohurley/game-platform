import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import { user } from "./auth";
import { walletTransactions } from "./wallet";

/**
 * Agents sell and buy back points face to face, with their own points and
 * their own cash.
 */
const AGENT_STATUSES = ["pending", "active", "suspended", "refused"] as const;

/** One line for each account which asked to become an agent. */
export const agents = pgTable(
  "agents",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    /** What a player types to find this agent. Given when accepted, then never changed. */
    code: text("code"),
    status: text("status", { enum: AGENT_STATUSES }).notNull().default("pending"),
    fullName: text("full_name").notNull(),
    phone: text("phone").notNull(),
    town: text("town").notNull(),
    /** Where the players find them. */
    place: text("place").notNull(),
    conditionsAcceptedAt: timestamp("conditions_accepted_at").notNull(),
    /** Why it was refused. */
    adminNote: text("admin_note"),
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("agents_code_uq").on(table.code),
    index("agents_status_idx").on(table.status, table.createdAt),
    check("agents_status_valid", sql`${table.status} in ('pending', 'active', 'suspended', 'refused')`),
    check("agents_code_given", sql`${table.status} not in ('active', 'suspended') or ${table.code} is not null`),
  ],
);

/** The choices of the owner, on a single row. A null is « not chosen yet », never a zero. */
export const agentSettings = pgTable(
  "agent_settings",
  {
    id: text("id").primaryKey(),
    open: boolean("open").notNull().default(false),
    /** Hundredths of a percent of the points of the operation. */
    depositBps: integer("deposit_bps"),
    withdrawalBps: integer("withdrawal_bps"),
    /** The day of the week the commissions are paid: 1 is Monday, 7 is Sunday. */
    payday: integer("payday"),
    /** The money one agent may handle in one day, in the smallest units. */
    dailyLimitMinor: bigint("daily_limit_minor", { mode: "number" }),
    /** Where and when the agents find the office. */
    office: text("office").notNull().default(""),
    conditions: text("conditions").notNull().default(""),
    updatedBy: text("updated_by"),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    check("agent_settings_singleton", sql`${table.id} = 'default'`),
    check(
      "agent_settings_valid",
      sql`${table.depositBps} between 0 and 9999 and ${table.withdrawalBps} between 0 and 9999 and ${table.payday} between 1 and 7 and ${table.dailyLimitMinor} > 0`,
    ),
    check(
      "agent_settings_open_complete",
      sql`not ${table.open} or (${table.depositBps} is not null and ${table.withdrawalBps} is not null and ${table.payday} is not null and ${table.dailyLimitMinor} is not null and ${table.office} <> '' and ${table.conditions} <> '')`,
    ),
  ],
);

/**
 * deposit: a player gave money, the points of the agent went to them.
 * withdrawal: the points of a player went to the agent, who gave the money.
 * cash_out: the agent gave points back at the office and received the money.
 * Points move only when the line becomes « done ».
 */
export const agentOperations = pgTable(
  "agent_operations",
  {
    id: text("id").primaryKey(),
    kind: text("kind", { enum: ["deposit", "withdrawal", "cash_out"] }).notNull(),
    status: text("status", { enum: ["pending", "done", "cancelled"] }).notNull(),
    /** Null as long as no agent took the withdrawal a player prepared. */
    agentId: text("agent_id").references(() => user.id, { onDelete: "cascade" }),
    /** Null for a cash_out. */
    playerId: text("player_id").references(() => user.id, { onDelete: "cascade" }),

    /** Points of the player, or given back by the agent. */
    points: bigint("points", { mode: "number" }).notNull(),
    /** Points which moved in the wallet of the agent, without sign. */
    agentPoints: bigint("agent_points", { mode: "number" }).notNull(),
    moneyMinor: bigint("money_minor", { mode: "number" }).notNull(),
    currency: text("currency").notNull(),

    /** Fixed when done: another percentage later changes nothing. */
    commission: bigint("commission", { mode: "number" }).notNull().default(0),
    commissionPaidAt: timestamp("commission_paid_at"),

    /** The number one side reads and the other types. Erased once used. */
    secret: text("secret"),
    tries: integer("tries").notNull().default(0),
    expiresAt: timestamp("expires_at"),

    idempotencyKey: text("idempotency_key").notNull(),
    transactionId: text("transaction_id").references(() => walletTransactions.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    doneAt: timestamp("done_at"),
  },
  (table) => [
    uniqueIndex("agent_operations_idem_uq").on(table.idempotencyKey),
    index("agent_operations_agent_idx").on(table.agentId, table.createdAt),
    index("agent_operations_player_idx").on(table.playerId, table.createdAt),
    check("agent_operations_kind_valid", sql`${table.kind} in ('deposit', 'withdrawal', 'cash_out')`),
    check("agent_operations_status_valid", sql`${table.status} in ('pending', 'done', 'cancelled')`),
    check(
      "agent_operations_amounts_valid",
      sql`${table.points} > 0 and ${table.agentPoints} > 0 and ${table.moneyMinor} > 0 and ${table.commission} >= 0 and char_length(${table.currency}) = 3`,
    ),
    check("agent_operations_done_complete", sql`${table.status} <> 'done' or (${table.agentId} is not null and ${table.doneAt} is not null)`),
  ],
);
