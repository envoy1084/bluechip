ALTER TABLE "agent_sessions" ADD COLUMN "moved_from_version" text;--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD COLUMN "moved_from_guard" text;--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD COLUMN "moved_from_rules" text;--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD COLUMN "moved_from_hook" text;