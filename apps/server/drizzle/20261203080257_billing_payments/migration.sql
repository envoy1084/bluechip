CREATE TABLE "billing_payments" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"plan" text NOT NULL,
	"period" text NOT NULL,
	"price" numeric(78,0) NOT NULL,
	"credit" numeric(78,0) NOT NULL,
	"amount" numeric(78,0) NOT NULL,
	"from" timestamp with time zone NOT NULL,
	"until" timestamp with time zone NOT NULL,
	"status" text NOT NULL,
	"user_op_hash" text NOT NULL,
	"tx_hash" text,
	"created_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "billing_payments_user_until_idx" ON "billing_payments" ("user_id","until");--> statement-breakpoint
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;