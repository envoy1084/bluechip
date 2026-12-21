ALTER TABLE "billing_payments" ADD COLUMN "credits" uuid;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD COLUMN "credited" numeric(78,0) DEFAULT '0' NOT NULL;