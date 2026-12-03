CREATE TABLE "foreign_sessions" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"permission_id" text NOT NULL,
	"found_at" timestamp with time zone NOT NULL,
	"gone_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX "foreign_sessions_user_permission_idx" ON "foreign_sessions" ("user_id","permission_id");--> statement-breakpoint
ALTER TABLE "foreign_sessions" ADD CONSTRAINT "foreign_sessions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;