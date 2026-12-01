DROP TABLE "session_policies";--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD COLUMN "catalog" text NOT NULL;--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD COLUMN "config_pointer" text NOT NULL;