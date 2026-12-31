/** What an administrator keeps about an account: excluded or not, its connections, their notes. */
import { sql } from "drizzle-orm";
import { check, index, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import { user } from "./auth";

/** One line each time an account is excluded. Its steps are done in order, and again until they work. */
export const exclusions = pgTable(
  "exclusions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    reason: text("reason").notNull(),
    /** What the file showed that day. */
    facts: jsonb("facts").$type<string[]>().notNull().default([]),
    adminId: text("admin_id").notNull(),

    /** Refuse the withdrawals which wait, or leave them. */
    withdrawal: text("withdrawal", { enum: ["refuse", "keep"] }).notNull(),
    points: text("points", { enum: ["keep", "players", "site"] }).notNull(),
    /** With « players »: who receives. */
    pointsTo: jsonb("points_to").$type<string[]>().notNull().default([]),
    seatDoneAt: timestamp("seat_done_at"),
    withdrawalDoneAt: timestamp("withdrawal_done_at"),
    pointsDoneAt: timestamp("points_done_at"),

    liftedAt: timestamp("lifted_at"),
    liftedBy: text("lifted_by"),
    liftReason: text("lift_reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("exclusions_open_uq").on(table.userId).where(sql`${table.liftedAt} is null`),
    index("exclusions_user_idx").on(table.userId, table.createdAt),
    check("exclusions_choices_valid", sql`${table.withdrawal} in ('refuse', 'keep') and ${table.points} in ('keep', 'players', 'site')`),
    check("exclusions_lifted_complete", sql`(${table.liftedAt} is null) = (${table.liftedBy} is null)`),
  ],
);

/** The address of an excluded account cannot sign up again. Never the address itself. */
export const blockedAddresses = pgTable("blocked_addresses", {
  fingerprint: text("fingerprint").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** Every time somebody came in, or was refused. Kept LEGAL.connectionDays. */
export const connections = pgTable(
  "connections",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** `signup`: a new account refused, with the address of an excluded one. */
    result: text("result", { enum: ["in", "refused", "signup"] }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    /** The session it opened: written once. */
    sessionId: text("session_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("connections_session_uq").on(table.sessionId),
    index("connections_user_idx").on(table.userId, table.createdAt),
    index("connections_address_idx").on(table.ipAddress),
    index("connections_created_idx").on(table.createdAt),
    check("connections_result_valid", sql`${table.result} in ('in', 'refused', 'signup')`),
  ],
);

/** Between administrators: the player never sees them. */
export const adminNotes = pgTable(
  "admin_notes",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    adminId: text("admin_id").notNull(),
    text: text("text").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("admin_notes_user_idx").on(table.userId, table.createdAt),
    check("admin_notes_text_valid", sql`char_length(${table.text}) between 1 and 500`),
  ],
);

/** What happened to an account and which no other table dates. */
export const accountEvents = pgTable(
  "account_events",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Address confirmed; the player asked to leave; came back in time. */
    kind: text("kind", { enum: ["confirmed", "leave", "kept"] }).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("account_events_user_idx").on(table.userId, table.createdAt),
    check("account_events_kind_valid", sql`${table.kind} in ('confirmed', 'leave', 'kept')`),
  ],
);
