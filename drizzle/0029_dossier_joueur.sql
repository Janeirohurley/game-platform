CREATE TABLE "admin_notes" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"admin_id" text NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "admin_notes_text_valid" CHECK (char_length("admin_notes"."text") between 1 and 500)
);
--> statement-breakpoint
CREATE TABLE "blocked_addresses" (
	"fingerprint" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "connections" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"result" text NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"session_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "connections_result_valid" CHECK ("connections"."result" in ('in', 'refused', 'signup'))
);
--> statement-breakpoint
CREATE TABLE "exclusions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"reason" text NOT NULL,
	"facts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"admin_id" text NOT NULL,
	"withdrawal" text NOT NULL,
	"points" text NOT NULL,
	"points_to" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"seat_done_at" timestamp,
	"withdrawal_done_at" timestamp,
	"points_done_at" timestamp,
	"lifted_at" timestamp,
	"lifted_by" text,
	"lift_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "exclusions_choices_valid" CHECK ("exclusions"."withdrawal" in ('refuse', 'keep') and "exclusions"."points" in ('keep', 'players', 'site')),
	CONSTRAINT "exclusions_lifted_complete" CHECK (("exclusions"."lifted_at" is null) = ("exclusions"."lifted_by" is null))
);
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "excluded_at" timestamp;--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "frozen_reason" text;--> statement-breakpoint
ALTER TABLE "admin_notes" ADD CONSTRAINT "admin_notes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blocked_addresses" ADD CONSTRAINT "blocked_addresses_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exclusions" ADD CONSTRAINT "exclusions_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_notes_user_idx" ON "admin_notes" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "connections_session_uq" ON "connections" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "connections_user_idx" ON "connections" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "connections_address_idx" ON "connections" USING btree ("ip_address");--> statement-breakpoint
CREATE INDEX "connections_created_idx" ON "connections" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "exclusions_open_uq" ON "exclusions" USING btree ("user_id") WHERE "exclusions"."lifted_at" is null;--> statement-breakpoint
CREATE INDEX "exclusions_user_idx" ON "exclusions" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "admin_audit_log_target_idx" ON "admin_audit_log" USING btree ("target_user_id");--> statement-breakpoint
CREATE INDEX "ledger_entries_account_idx" ON "ledger_entries" USING btree ("account");--> statement-breakpoint
-- The connections still open are the only ones the site knows: the history starts with them.
INSERT INTO "connections" ("id", "user_id", "result", "ip_address", "user_agent", "session_id", "created_at")
SELECT gen_random_uuid()::text, "user_id", 'in', "ip_address", "user_agent", "id", "created_at"
FROM "session" WHERE "impersonated_by" IS NULL
ON CONFLICT DO NOTHING;
