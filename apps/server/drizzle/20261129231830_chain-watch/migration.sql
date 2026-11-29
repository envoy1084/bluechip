CREATE TABLE "chain_watch_cursors" (
	"stream" text PRIMARY KEY,
	"block_number" bigint NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reconciliation_due" (
	"user_id" uuid PRIMARY KEY,
	"due_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "accounts_created_at_idx" ON "accounts" ("created_at");--> statement-breakpoint
ALTER TABLE "reconciliation_due" ADD CONSTRAINT "reconciliation_due_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;