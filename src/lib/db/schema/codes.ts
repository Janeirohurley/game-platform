import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { user } from "./auth";

/** The wrong tries in a row, and until when nothing is read any more. */
const guard = {
  tries: integer("tries").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
};

/** The 6 digits a person types before their points leave. Only a hash of them is kept. */
export const secretCodes = pgTable("secret_codes", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  hash: text("hash").notNull(),
  ...guard,
  /** When it was chosen. The link of the mail is signed with it: used once, it is dead. */
  chosenAt: timestamp("chosen_at").notNull(),
});

/** The app on the phone of an administrator, which shows 6 new digits every 30 seconds. */
export const adminCodes = pgTable("admin_codes", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** Shared with the app, encrypted. */
  secret: text("secret").notNull(),
  /** When the app proved that it works. An opened door is signed with it. */
  confirmedAt: timestamp("confirmed_at").notNull(),
  /** The last 30 seconds used: the same digits never open twice. */
  lastStep: integer("last_step").notNull().default(0),
  /** Hash of the code on paper, for a lost phone. Using it gives a new one. */
  recovery: text("recovery").notNull(),
  ...guard,
});
