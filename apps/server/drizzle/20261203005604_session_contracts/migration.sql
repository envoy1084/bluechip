ALTER TABLE "agent_sessions" ADD COLUMN "contracts_version" text NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD COLUMN "trade_guard" text NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD COLUMN "standard_rules" text NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD COLUMN "session_hook" text NOT NULL;