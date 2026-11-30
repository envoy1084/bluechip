CREATE TABLE "user_operations" (
	"hash" text PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"account" text NOT NULL,
	"lane" integer,
	"nonce" numeric(78,0) NOT NULL,
	"kind" text NOT NULL,
	"payer" text NOT NULL,
	"max_usd" double precision NOT NULL,
	"cost_usd" double precision,
	"status" text NOT NULL,
	"reason" text,
	"tx_hash" text,
	"block_number" numeric(78,0),
	"created_at" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "user_operations_account_status_idx" ON "user_operations" ("account","status");--> statement-breakpoint
ALTER TABLE "user_operations" ADD CONSTRAINT "user_operations_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;