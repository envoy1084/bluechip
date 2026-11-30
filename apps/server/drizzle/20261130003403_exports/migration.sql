CREATE TABLE "exports" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"request_id" text NOT NULL,
	"kind" text NOT NULL,
	"format" text NOT NULL,
	"tax_year" integer,
	"status" text NOT NULL,
	"object_key" text,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "exports_user_idx" ON "exports" ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "exports" ADD CONSTRAINT "exports_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;