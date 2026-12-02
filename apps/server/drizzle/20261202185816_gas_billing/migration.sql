ALTER TABLE "user_operations" ADD COLUMN "billed_usd" double precision;--> statement-breakpoint
ALTER TABLE "user_operations" ADD COLUMN "billed_at" timestamp with time zone;