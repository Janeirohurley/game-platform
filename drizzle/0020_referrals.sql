CREATE TABLE "referral_codes" (
	"user_id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "referral_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"open" boolean DEFAULT false NOT NULL,
	"unit" text,
	"inviter_amount" bigint,
	"friend_amount" bigint,
	"max_paid" integer,
	"unlimited" boolean DEFAULT false NOT NULL,
	"updated_by" text,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "referral_settings_singleton" CHECK ("referral_settings"."id" = 'default'),
	CONSTRAINT "referral_settings_unit_valid" CHECK ("referral_settings"."unit" in ('points', 'tokens')),
	CONSTRAINT "referral_settings_amounts_valid" CHECK ("referral_settings"."inviter_amount" >= 0 and "referral_settings"."friend_amount" >= 0),
	CONSTRAINT "referral_settings_max_paid_valid" CHECK ("referral_settings"."max_paid" > 0),
	CONSTRAINT "referral_settings_open_complete" CHECK (not "referral_settings"."open" or ("referral_settings"."unit" is not null and "referral_settings"."inviter_amount" is not null and "referral_settings"."friend_amount" is not null and ("referral_settings"."unlimited" or "referral_settings"."max_paid" is not null)))
);
--> statement-breakpoint
CREATE TABLE "referrals" (
	"id" text PRIMARY KEY NOT NULL,
	"inviter_id" text NOT NULL,
	"friend_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"confirmed_at" timestamp,
	"qualified_at" timestamp,
	"paid_at" timestamp,
	"unit" text,
	"inviter_amount" bigint,
	"friend_amount" bigint,
	CONSTRAINT "referrals_not_self" CHECK ("referrals"."inviter_id" <> "referrals"."friend_id"),
	CONSTRAINT "referrals_paid_complete" CHECK ("referrals"."paid_at" is null or ("referrals"."qualified_at" is not null and "referrals"."unit" is not null and "referrals"."inviter_amount" is not null and "referrals"."friend_amount" is not null))
);
--> statement-breakpoint
ALTER TABLE "game_matches" ADD COLUMN "left_early" boolean;--> statement-breakpoint
ALTER TABLE "referral_codes" ADD CONSTRAINT "referral_codes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_inviter_id_user_id_fk" FOREIGN KEY ("inviter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_friend_id_user_id_fk" FOREIGN KEY ("friend_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "referral_codes_code_uq" ON "referral_codes" USING btree (lower("code"));--> statement-breakpoint
CREATE UNIQUE INDEX "referrals_friend_uq" ON "referrals" USING btree ("friend_id");--> statement-breakpoint
CREATE INDEX "referrals_inviter_idx" ON "referrals" USING btree ("inviter_id","created_at");