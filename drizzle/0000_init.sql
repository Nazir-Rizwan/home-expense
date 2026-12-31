CREATE TABLE "committee_members" (
	"id" uuid PRIMARY KEY NOT NULL,
	"updated_at" bigint NOT NULL,
	"synced_at" bigint NOT NULL,
	"committee_id" uuid NOT NULL,
	"person_id" uuid,
	"payout_turn" integer
);
--> statement-breakpoint
CREATE TABLE "committee_payments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"updated_at" bigint NOT NULL,
	"synced_at" bigint NOT NULL,
	"committee_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"month" text NOT NULL,
	"amount" bigint NOT NULL,
	"date" date NOT NULL,
	"method" text NOT NULL,
	"txn_ref" text,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "committees" (
	"id" uuid PRIMARY KEY NOT NULL,
	"updated_at" bigint NOT NULL,
	"synced_at" bigint NOT NULL,
	"name" text NOT NULL,
	"monthly_amount" bigint NOT NULL,
	"total_members" integer NOT NULL,
	"start_month" text NOT NULL,
	"my_role" text NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "deleted_log" (
	"id" uuid PRIMARY KEY NOT NULL,
	"table_name" text NOT NULL,
	"deleted_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "investments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"updated_at" bigint NOT NULL,
	"synced_at" bigint NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"platform" text,
	"invested" bigint NOT NULL,
	"current_value" bigint NOT NULL,
	"date" date NOT NULL,
	"status" text NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "loan_payments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"updated_at" bigint NOT NULL,
	"synced_at" bigint NOT NULL,
	"loan_id" uuid NOT NULL,
	"amount" bigint NOT NULL,
	"date" date NOT NULL,
	"method" text NOT NULL,
	"txn_ref" text,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "loans" (
	"id" uuid PRIMARY KEY NOT NULL,
	"updated_at" bigint NOT NULL,
	"synced_at" bigint NOT NULL,
	"person_id" uuid NOT NULL,
	"direction" text NOT NULL,
	"amount" bigint NOT NULL,
	"date" date NOT NULL,
	"due_date" date,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "people" (
	"id" uuid PRIMARY KEY NOT NULL,
	"updated_at" bigint NOT NULL,
	"synced_at" bigint NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"updated_at" bigint NOT NULL,
	"synced_at" bigint NOT NULL,
	"type" text NOT NULL,
	"amount" bigint NOT NULL,
	"category" text NOT NULL,
	"date" date NOT NULL,
	"method" text NOT NULL,
	"txn_ref" text,
	"person_id" uuid,
	"note" text
);
--> statement-breakpoint
CREATE INDEX "committee_members_synced_at_idx" ON "committee_members" USING btree ("synced_at");--> statement-breakpoint
CREATE INDEX "committee_payments_synced_at_idx" ON "committee_payments" USING btree ("synced_at");--> statement-breakpoint
CREATE INDEX "committees_synced_at_idx" ON "committees" USING btree ("synced_at");--> statement-breakpoint
CREATE INDEX "deleted_log_deleted_at_idx" ON "deleted_log" USING btree ("deleted_at");--> statement-breakpoint
CREATE INDEX "investments_synced_at_idx" ON "investments" USING btree ("synced_at");--> statement-breakpoint
CREATE INDEX "loan_payments_synced_at_idx" ON "loan_payments" USING btree ("synced_at");--> statement-breakpoint
CREATE INDEX "loans_synced_at_idx" ON "loans" USING btree ("synced_at");--> statement-breakpoint
CREATE INDEX "people_synced_at_idx" ON "people" USING btree ("synced_at");--> statement-breakpoint
CREATE INDEX "transactions_synced_at_idx" ON "transactions" USING btree ("synced_at");--> statement-breakpoint
CREATE INDEX "transactions_date_idx" ON "transactions" USING btree ("date");