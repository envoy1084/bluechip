ALTER TABLE "pnl_daily" ADD COLUMN "bluechip_fees" numeric(78,0) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "trades" ADD COLUMN "bluechip_fee" numeric(78,0) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "trades" ADD COLUMN "fee_bps" integer DEFAULT 0 NOT NULL;