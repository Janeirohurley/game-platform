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

/**
 * The choices of the owner, on a single row. A null is « not chosen yet »,
 * never a zero: the database refuses to open the referral while one is missing.
 */
export const referralSettings = pgTable(
  "referral_settings",
  {
    id: text("id").primaryKey(),
    open: boolean("open").notNull().default(false),
    unit: text("unit").$type<"points" | "tokens">(),
    inviterAmount: bigint("inviter_amount", { mode: "number" }),
    friendAmount: bigint("friend_amount", { mode: "number" }),
    /** Friends paid at most per inviter; `unlimited` is a choice of its own. */
    maxPaid: integer("max_paid"),
    unlimited: boolean("unlimited").notNull().default(false),
    updatedBy: text("updated_by"),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    check("referral_settings_singleton", sql`${table.id} = 'default'`),
    check("referral_settings_unit_valid", sql`${table.unit} in ('points', 'tokens')`),
    check(
      "referral_settings_amounts_valid",
      sql`${table.inviterAmount} >= 0 and ${table.friendAmount} >= 0`,
    ),
    check("referral_settings_max_paid_valid", sql`${table.maxPaid} > 0`),
    check(
      "referral_settings_open_complete",
      sql`not ${table.open} or (${table.unit} is not null and ${table.inviterAmount} is not null and ${table.friendAmount} is not null and (${table.unlimited} or ${table.maxPaid} is not null))`,
    ),
  ],
);

/** Made from the username, then never changed: a link already sent must work. */
export const referralCodes = pgTable(
  "referral_codes",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("referral_codes_code_uq").on(sql`lower(${table.code})`)],
);

/** Who invited whom. Unit and amounts are written when the reward is paid. */
export const referrals = pgTable(
  "referrals",
  {
    id: text("id").primaryKey(),
    inviterId: text("inviter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    friendId: text("friend_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    confirmedAt: timestamp("confirmed_at"),
    qualifiedAt: timestamp("qualified_at"),
    paidAt: timestamp("paid_at"),
    unit: text("unit").$type<"points" | "tokens">(),
    inviterAmount: bigint("inviter_amount", { mode: "number" }),
    friendAmount: bigint("friend_amount", { mode: "number" }),
  },
  (table) => [
    uniqueIndex("referrals_friend_uq").on(table.friendId),
    index("referrals_inviter_idx").on(table.inviterId, table.createdAt),
    check("referrals_not_self", sql`${table.inviterId} <> ${table.friendId}`),
    check(
      "referrals_paid_complete",
      sql`${table.paidAt} is null or (${table.qualifiedAt} is not null and ${table.unit} is not null and ${table.inviterAmount} is not null and ${table.friendAmount} is not null)`,
    ),
  ],
);
