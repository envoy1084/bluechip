CREATE TABLE "portfolio_due" (
	"user_id" uuid PRIMARY KEY,
	"due_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "automations" ADD COLUMN "trigger_symbols" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
CREATE INDEX "automations_trigger_symbols_idx" ON "automations" USING gin ("trigger_symbols");--> statement-breakpoint
ALTER TABLE "portfolio_due" ADD CONSTRAINT "portfolio_due_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;