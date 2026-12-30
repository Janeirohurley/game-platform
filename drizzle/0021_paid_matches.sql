CREATE TABLE "match_results_waiting" (
	"room_id" text PRIMARY KEY NOT NULL,
	"report" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "match_stake_holds" ADD COLUMN "seat_id" text;--> statement-breakpoint
ALTER TABLE "match_stakes" ADD COLUMN "return_seconds" integer;--> statement-breakpoint
ALTER TABLE "match_stakes" ADD COLUMN "payout_error" text;--> statement-breakpoint
ALTER TABLE "wallet_settings" ADD COLUMN "paid_open" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "wallet_settings" ADD COLUMN "paid_currencies" text;--> statement-breakpoint
ALTER TABLE "wallet_settings" ADD COLUMN "paid_rake_bps" integer;--> statement-breakpoint
ALTER TABLE "wallet_settings" ADD COLUMN "paid_return_seconds" integer;--> statement-breakpoint
ALTER TABLE "wallet_settings" ADD COLUMN "paid_quick_prices" bigint[];--> statement-breakpoint
ALTER TABLE "wallet_settings" ADD CONSTRAINT "wallet_settings_paid_valid" CHECK ("wallet_settings"."paid_currencies" in ('points', 'points_tokens') and "wallet_settings"."paid_rake_bps" >= 0 and "wallet_settings"."paid_rake_bps" < 10000 and "wallet_settings"."paid_return_seconds" in (30, 120));--> statement-breakpoint
ALTER TABLE "wallet_settings" ADD CONSTRAINT "wallet_settings_paid_open_complete" CHECK (not "wallet_settings"."paid_open" or ("wallet_settings"."paid_currencies" is not null and "wallet_settings"."paid_rake_bps" is not null and "wallet_settings"."paid_return_seconds" is not null));