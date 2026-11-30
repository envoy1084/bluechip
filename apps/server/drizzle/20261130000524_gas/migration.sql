CREATE TABLE "gas_days" (
	"day" text PRIMARY KEY,
	"sponsored_usd" double precision DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gas_months" (
	"user_id" uuid,
	"month" text,
	"sponsored_usd" double precision DEFAULT 0 NOT NULL,
	"usdc_usd" double precision DEFAULT 0 NOT NULL,
	CONSTRAINT "gas_months_pkey" PRIMARY KEY("user_id","month")
);
--> statement-breakpoint
CREATE TABLE "gas_reservations" (
	"key" text PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"payer" text NOT NULL,
	"usd" double precision NOT NULL,
	"until" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gas_settings" (
	"user_id" uuid PRIMARY KEY,
	"mode" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "gas_reservations_user_idx" ON "gas_reservations" ("user_id","payer");--> statement-breakpoint
ALTER TABLE "gas_months" ADD CONSTRAINT "gas_months_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "gas_reservations" ADD CONSTRAINT "gas_reservations_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "gas_settings" ADD CONSTRAINT "gas_settings_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;