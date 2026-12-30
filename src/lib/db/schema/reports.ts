import { sql } from "drizzle-orm";
import { check, index, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import { REPORT_REASONS, REPORT_TEXT_MAX, type ReportReason } from "../../reports/reasons";
import { user } from "./auth";

const REASON_SQL_LIST = Object.keys(REPORT_REASONS).map((reason) => `'${reason}'`).join(", ");

/** A player reported by another one: a person reads it, nothing is automatic. */
export const reports = pgTable(
  "reports",
  {
    id: text("id").primaryKey(),
    reporterId: text("reporter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    reportedId: text("reported_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    reason: text("reason").$type<ReportReason>().notNull(),
    text: text("text").notNull().default(""),
    /** Where it happened, when the server could check it. */
    roomId: text("room_id"),
    gameId: text("game_id"),
    status: text("status", { enum: ["open", "closed"] }).notNull().default("open"),
    decision: text("decision", { enum: ["disabled", "dismissed"] }),
    decidedBy: text("decided_by"),
    decidedAt: timestamp("decided_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("reports_open_uq").on(table.reporterId, table.reportedId).where(sql`${table.status} = 'open'`),
    index("reports_reporter_idx").on(table.reporterId, table.createdAt),
    index("reports_reported_idx").on(table.reportedId),
    index("reports_status_idx").on(table.status, table.createdAt),
    check("reports_not_self", sql`${table.reporterId} <> ${table.reportedId}`),
    check("reports_reason_valid", sql`${table.reason} in (${sql.raw(REASON_SQL_LIST)})`),
    check(
      "reports_text_valid",
      sql`char_length(${table.text}) <= ${sql.raw(String(REPORT_TEXT_MAX))} and (${table.reason} <> 'other' or ${table.text} <> '')`,
    ),
    check(
      "reports_decision_valid",
      sql`(${table.status} = 'open' and ${table.decision} is null) or (${table.status} = 'closed' and ${table.decision} in ('disabled', 'dismissed') and ${table.decidedAt} is not null)`,
    ),
  ],
);
