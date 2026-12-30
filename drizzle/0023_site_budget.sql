CREATE TABLE "cash_entries" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"reason" text NOT NULL,
	"admin_id" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"transaction_id" text,
	"withdrawal_request_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "cash_entries_currency_format" CHECK (char_length("cash_entries"."currency") = 3),
	CONSTRAINT "cash_entries_amount_valid" CHECK (case "cash_entries"."kind"
        when 'opening' then "cash_entries"."amount_minor" >= 0
        when 'sale' then "cash_entries"."amount_minor" > 0
        when 'income' then "cash_entries"."amount_minor" > 0
        when 'withdrawal' then "cash_entries"."amount_minor" < 0
        when 'expense' then "cash_entries"."amount_minor" < 0
        else false end)
);
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" text PRIMARY KEY NOT NULL,
	"reporter_id" text NOT NULL,
	"reported_id" text NOT NULL,
	"reason" text NOT NULL,
	"text" text DEFAULT '' NOT NULL,
	"room_id" text,
	"game_id" text,
	"status" text DEFAULT 'open' NOT NULL,
	"decision" text,
	"decided_by" text,
	"decided_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "reports_not_self" CHECK ("reports"."reporter_id" <> "reports"."reported_id"),
	CONSTRAINT "reports_reason_valid" CHECK ("reports"."reason" in ('cheating', 'insults', 'collusion', 'blocking', 'profile', 'other')),
	CONSTRAINT "reports_text_valid" CHECK (char_length("reports"."text") <= 500 and ("reports"."reason" <> 'other' or "reports"."text" <> '')),
	CONSTRAINT "reports_decision_valid" CHECK (("reports"."status" = 'open' and "reports"."decision" is null) or ("reports"."status" = 'closed' and "reports"."decision" in ('disabled', 'dismissed') and "reports"."decided_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "wallet_transactions" DROP CONSTRAINT "wallet_transactions_type_valid";--> statement-breakpoint
ALTER TABLE "wallet_transactions" ALTER COLUMN "wallet_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
ALTER TABLE "wallet_settings" ADD COLUMN "budget_alert_points" bigint;--> statement-breakpoint
ALTER TABLE "cash_entries" ADD CONSTRAINT "cash_entries_transaction_id_wallet_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."wallet_transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cash_entries" ADD CONSTRAINT "cash_entries_withdrawal_request_id_withdrawal_requests_id_fk" FOREIGN KEY ("withdrawal_request_id") REFERENCES "public"."withdrawal_requests"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporter_id_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_reported_id_user_id_fk" FOREIGN KEY ("reported_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cash_entries_idem_uq" ON "cash_entries" USING btree ("idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_entries_transaction_uq" ON "cash_entries" USING btree ("transaction_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_entries_withdrawal_uq" ON "cash_entries" USING btree ("withdrawal_request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "cash_entries_opening_uq" ON "cash_entries" USING btree ("kind") WHERE "cash_entries"."kind" = 'opening';--> statement-breakpoint
CREATE INDEX "cash_entries_created_idx" ON "cash_entries" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "reports_open_uq" ON "reports" USING btree ("reporter_id","reported_id") WHERE "reports"."status" = 'open';--> statement-breakpoint
CREATE INDEX "reports_reporter_idx" ON "reports" USING btree ("reporter_id","created_at");--> statement-breakpoint
CREATE INDEX "reports_reported_idx" ON "reports" USING btree ("reported_id");--> statement-breakpoint
CREATE INDEX "reports_status_idx" ON "reports" USING btree ("status","created_at");--> statement-breakpoint
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_wallet_known" CHECK (("wallet_transactions"."wallet_id" is null) = ("wallet_transactions"."type" in ('recharge', 'withdrawal_paid', 'opening')));--> statement-breakpoint
ALTER TABLE "wallet_transactions" ADD CONSTRAINT "wallet_transactions_type_valid" CHECK ("wallet_transactions"."type" in ('deposit', 'withdrawal', 'payment', 'refund', 'reversal', 'stake', 'payout', 'adjustment', 'recharge', 'withdrawal_paid', 'opening'));--> statement-breakpoint
ALTER TABLE "wallet_settings" ADD CONSTRAINT "wallet_settings_budget_alert_valid" CHECK ("wallet_settings"."budget_alert_points" >= 0);--> statement-breakpoint
-- The withdrawals still open were taken outside the site: their points now wait in hold:withdrawals. Written once.
WITH "open" AS (
	SELECT sum("amount_minor")::bigint AS "total" FROM "withdrawal_requests" WHERE "status" IN ('pending', 'approved') AND "currency" = 'PTS'
), "moved" AS (
	INSERT INTO "wallet_transactions" ("id", "wallet_id", "type", "status", "currency", "gross_amount", "net_amount", "idempotency_key", "metadata", "completed_at")
	SELECT 'opening-withdrawals', NULL, 'opening', 'succeeded', 'PTS', "total", "total", 'opening:withdrawals', '{"reason":"Retraits déjà demandés"}'::jsonb, now()
	FROM "open" WHERE "total" > 0
	ON CONFLICT ("idempotency_key") DO NOTHING
	RETURNING "id", "gross_amount"
)
INSERT INTO "ledger_entries" ("id", "transaction_id", "wallet_id", "account", "amount_minor", "currency")
SELECT "moved"."id" || "leg"."suffix", "moved"."id", NULL, "leg"."account", "leg"."sign" * "moved"."gross_amount", 'PTS'
FROM "moved" CROSS JOIN (VALUES ('-out', 'external:manual', -1), ('-in', 'hold:withdrawals', 1)) AS "leg"("suffix", "account", "sign");
