-- The event log and the audit log: partitioned by month (`EventPartitions` makes each month's partition ahead of
-- time; rows of a month without one land in the default partition), and append-only for everyone: a trigger refuses
-- every update and delete, and truncation.
CREATE FUNCTION bluechip_refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END
$$;
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid NOT NULL,
	"tx" bigint NOT NULL DEFAULT pg_current_xact_id()::text::bigint,
	"type" text NOT NULL,
	"user_id" uuid,
	"account" text,
	"bucket" smallint NOT NULL,
	"payload" jsonb NOT NULL,
	"causation_id" uuid,
	"correlation_id" text,
	"trace_id" text,
	"at" timestamp with time zone NOT NULL,
	PRIMARY KEY ("id", "at")
) PARTITION BY RANGE ("at");
--> statement-breakpoint
CREATE TABLE "events_default" PARTITION OF "events" DEFAULT;
--> statement-breakpoint
CREATE INDEX "events_bucket_order_idx" ON "events" ("bucket", "tx", "id");
--> statement-breakpoint
CREATE INDEX "events_user_id_idx" ON "events" ("user_id", "id");
--> statement-breakpoint
CREATE TRIGGER "events_append_only" BEFORE UPDATE OR DELETE ON "events"
	FOR EACH ROW EXECUTE FUNCTION bluechip_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "events_no_truncate" BEFORE TRUNCATE ON "events"
	FOR EACH STATEMENT EXECUTE FUNCTION bluechip_refuse_change();
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"actor" text NOT NULL,
	"actor_id" text,
	"via" text NOT NULL,
	"action" text NOT NULL,
	"target" jsonb,
	"outcome" text NOT NULL,
	"reason" text,
	"request_id" text,
	"trace_id" text,
	"client" jsonb,
	"summary" text NOT NULL,
	"changes" jsonb,
	"prev_hash" text NOT NULL,
	"hash" text NOT NULL,
	PRIMARY KEY ("id", "at")
) PARTITION BY RANGE ("at");
--> statement-breakpoint
CREATE TABLE "audit_log_default" PARTITION OF "audit_log" DEFAULT;
--> statement-breakpoint
CREATE INDEX "audit_log_user_seq_idx" ON "audit_log" ("user_id", "seq");
--> statement-breakpoint
CREATE TRIGGER "audit_log_append_only" BEFORE UPDATE OR DELETE ON "audit_log"
	FOR EACH ROW EXECUTE FUNCTION bluechip_refuse_change();
--> statement-breakpoint
CREATE TRIGGER "audit_log_no_truncate" BEFORE TRUNCATE ON "audit_log"
	FOR EACH STATEMENT EXECUTE FUNCTION bluechip_refuse_change();
