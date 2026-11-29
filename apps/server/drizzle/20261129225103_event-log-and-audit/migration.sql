CREATE TABLE "activity_items" (
	"event_id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"ref_id" text NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_heads" (
	"user_id" uuid PRIMARY KEY,
	"seq" integer NOT NULL,
	"hash" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_cursors" (
	"group" text,
	"bucket" smallint,
	"last_tx" bigint NOT NULL,
	"last_id" uuid NOT NULL,
	CONSTRAINT "event_cursors_pkey" PRIMARY KEY("group","bucket")
);
--> statement-breakpoint
DROP TABLE "audit_events";--> statement-breakpoint
CREATE INDEX "activity_items_user_at_idx" ON "activity_items" ("user_id","at");