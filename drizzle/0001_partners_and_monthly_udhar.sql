CREATE TABLE "investment_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"updated_at" bigint NOT NULL,
	"synced_at" bigint NOT NULL,
	"investment_id" uuid NOT NULL,
	"person_id" uuid,
	"kind" text NOT NULL,
	"amount" bigint NOT NULL,
	"month" text,
	"date" date NOT NULL,
	"method" text NOT NULL,
	"txn_ref" text,
	"note" text
);
--> statement-breakpoint
ALTER TABLE "loans" ADD COLUMN "monthly_amount" bigint;--> statement-breakpoint
CREATE INDEX "investment_entries_synced_at_idx" ON "investment_entries" USING btree ("synced_at");