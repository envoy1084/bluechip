CREATE TABLE "feedback" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"source" text NOT NULL,
	"kind" text NOT NULL,
	"rating" text,
	"text" text,
	"expected" text,
	"about" jsonb NOT NULL,
	"surface" text,
	"path" text,
	"context" jsonb NOT NULL,
	"status" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "feedback_dedupe_key_idx" ON "feedback" ("dedupe_key");--> statement-breakpoint
CREATE INDEX "feedback_user_created_at_idx" ON "feedback" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "feedback_status_created_at_idx" ON "feedback" ("status","created_at");--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;