CREATE TABLE "agent_operations" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"agent_id" text,
	"player_id" text,
	"points" bigint NOT NULL,
	"agent_points" bigint NOT NULL,
	"money_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"commission" bigint DEFAULT 0 NOT NULL,
	"commission_paid_at" timestamp,
	"secret" text,
	"tries" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp,
	"idempotency_key" text NOT NULL,
	"transaction_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"done_at" timestamp,
	CONSTRAINT "agent_operations_kind_valid" CHECK ("agent_operations"."kind" in ('deposit', 'withdrawal', 'cash_out')),
	CONSTRAINT "agent_operations_status_valid" CHECK ("agent_operations"."status" in ('pending', 'done', 'cancelled')),
	CONSTRAINT "agent_operations_amounts_valid" CHECK ("agent_operations"."points" > 0 and "agent_operations"."agent_points" > 0 and "agent_operations"."money_minor" > 0 and "agent_operations"."commission" >= 0 and char_length("agent_operations"."currency") = 3),
	CONSTRAINT "agent_operations_done_complete" CHECK ("agent_operations"."status" <> 'done' or ("agent_operations"."agent_id" is not null and "agent_operations"."done_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "agent_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"open" boolean DEFAULT false NOT NULL,
	"deposit_bps" integer,
	"withdrawal_bps" integer,
	"payday" integer,
	"daily_limit_minor" bigint,
	"office" text DEFAULT '' NOT NULL,
	"conditions" text DEFAULT '' NOT NULL,
	"updated_by" text,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "agent_settings_singleton" CHECK ("agent_settings"."id" = 'default'),
	CONSTRAINT "agent_settings_valid" CHECK ("agent_settings"."deposit_bps" between 0 and 9999 and "agent_settings"."withdrawal_bps" between 0 and 9999 and "agent_settings"."payday" between 1 and 7 and "agent_settings"."daily_limit_minor" > 0),
	CONSTRAINT "agent_settings_open_complete" CHECK (not "agent_settings"."open" or ("agent_settings"."deposit_bps" is not null and "agent_settings"."withdrawal_bps" is not null and "agent_settings"."payday" is not null and "agent_settings"."daily_limit_minor" is not null and "agent_settings"."office" <> '' and "agent_settings"."conditions" <> ''))
);
--> statement-breakpoint
CREATE TABLE "agents" (
	"user_id" text PRIMARY KEY NOT NULL,
	"code" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"full_name" text NOT NULL,
	"phone" text NOT NULL,
	"town" text NOT NULL,
	"place" text NOT NULL,
	"conditions_accepted_at" timestamp NOT NULL,
	"admin_note" text,
	"decided_by" text,
	"decided_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "agents_status_valid" CHECK ("agents"."status" in ('pending', 'active', 'suspended', 'refused')),
	CONSTRAINT "agents_code_given" CHECK ("agents"."status" not in ('active', 'suspended') or "agents"."code" is not null)
);
--> statement-breakpoint
ALTER TABLE "cash_entries" DROP CONSTRAINT "cash_entries_amount_valid";--> statement-breakpoint
ALTER TABLE "wallets" ADD COLUMN "agent_rules_at" timestamp;--> statement-breakpoint
ALTER TABLE "agent_operations" ADD CONSTRAINT "agent_operations_agent_id_user_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_operations" ADD CONSTRAINT "agent_operations_player_id_user_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_operations" ADD CONSTRAINT "agent_operations_transaction_id_wallet_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."wallet_transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agents" ADD CONSTRAINT "agents_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agent_operations_idem_uq" ON "agent_operations" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "agent_operations_agent_idx" ON "agent_operations" USING btree ("agent_id","created_at");--> statement-breakpoint
CREATE INDEX "agent_operations_player_idx" ON "agent_operations" USING btree ("player_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "agents_code_uq" ON "agents" USING btree ("code");--> statement-breakpoint
CREATE INDEX "agents_status_idx" ON "agents" USING btree ("status","created_at");--> statement-breakpoint
ALTER TABLE "cash_entries" ADD CONSTRAINT "cash_entries_amount_valid" CHECK (case "cash_entries"."kind"
        when 'opening' then "cash_entries"."amount_minor" >= 0
        when 'sale' then "cash_entries"."amount_minor" > 0
        when 'income' then "cash_entries"."amount_minor" > 0
        when 'withdrawal' then "cash_entries"."amount_minor" < 0
        when 'expense' then "cash_entries"."amount_minor" < 0
        when 'agent' then "cash_entries"."amount_minor" < 0
        else false end);