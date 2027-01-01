CREATE TABLE "deposit_requests" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"money_minor" bigint NOT NULL,
	"money_currency" text NOT NULL,
	"reference" text NOT NULL,
	"payer_number" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"idempotency_key" text NOT NULL,
	"admin_note" text,
	"transaction_id" text,
	"decided_by" text,
	"decided_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "deposit_requests_amounts_positive" CHECK ("deposit_requests"."amount_minor" > 0 and "deposit_requests"."money_minor" > 0),
	CONSTRAINT "deposit_requests_currency_format" CHECK (char_length("deposit_requests"."money_currency") = 3),
	CONSTRAINT "deposit_requests_status_valid" CHECK ("deposit_requests"."status" in ('pending', 'received', 'refused', 'cancelled'))
);
--> statement-breakpoint
ALTER TABLE "deposit_requests" ADD CONSTRAINT "deposit_requests_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deposit_requests" ADD CONSTRAINT "deposit_requests_transaction_id_wallet_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."wallet_transactions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "deposit_requests_idem_uq" ON "deposit_requests" USING btree ("idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "deposit_requests_reference_uq" ON "deposit_requests" USING btree ("reference") WHERE "deposit_requests"."status" in ('pending', 'received');--> statement-breakpoint
CREATE INDEX "deposit_requests_user_idx" ON "deposit_requests" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "deposit_requests_status_idx" ON "deposit_requests" USING btree ("status","created_at");