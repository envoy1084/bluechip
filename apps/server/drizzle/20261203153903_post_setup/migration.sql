-- After the schema: the logs, partitioned by month (`EventPartitions` makes each month's partition ahead of time; rows
-- of a month without one land in the default partition), the server's grants, the partition functions it may call,
-- and its read of the migrations table.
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

--> statement-breakpoint
-- The chain's facts about bluechip's accounts: partitioned by month like the event log (`EventPartitions` makes each
-- month's partition ahead of time), but correctable, so no append-only trigger: a reorganisation deletes the orphaned
-- fact's row. A log is recorded once per account: the unique key holds the partition's column too, as Postgres
-- requires, and a fact's block time is the same however it is read.
CREATE TABLE "chain_events" (
	"id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"account" text NOT NULL,
	"kind" text NOT NULL,
	"block_number" bigint NOT NULL,
	"block_hash" text NOT NULL,
	"tx_hash" text NOT NULL,
	"log_index" integer NOT NULL,
	"payload" jsonb NOT NULL,
	"event_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	PRIMARY KEY ("id", "at")
) PARTITION BY RANGE ("at");
--> statement-breakpoint
CREATE TABLE "chain_events_default" PARTITION OF "chain_events" DEFAULT;
--> statement-breakpoint
CREATE UNIQUE INDEX "chain_events_log_idx" ON "chain_events" ("tx_hash", "log_index", "account", "at");
--> statement-breakpoint
CREATE INDEX "chain_events_user_id_idx" ON "chain_events" ("user_id", "at");
--> statement-breakpoint
CREATE INDEX "chain_events_block_hash_idx" ON "chain_events" ("block_hash");

--> statement-breakpoint
-- Every metered fact, append-only like the event log and partitioned by month (`EventPartitions` makes the months
-- ahead). Its id is a UUIDv5 of its user, meter and fact, and `at` is the start of the month it counts in, so the key
-- (`id`, `at`) holds a replayed step to one event in its month (Postgres needs the partition column in a unique key);
-- `recorded_at` is when it was written. Each is written in the transaction that adds it to its counter.
CREATE TABLE "usage_events" (
	"id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"meter" text NOT NULL,
	"quantity" double precision NOT NULL,
	"fact" text NOT NULL,
	"period" text NOT NULL,
	"plan" text NOT NULL,
	"version" integer NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	PRIMARY KEY ("id", "at")
) PARTITION BY RANGE ("at");
--> statement-breakpoint
CREATE TABLE "usage_events_default" PARTITION OF "usage_events" DEFAULT;
--> statement-breakpoint
CREATE INDEX "usage_events_user_meter_idx" ON "usage_events" ("user_id", "meter", "period");
--> statement-breakpoint
CREATE TRIGGER "usage_events_append_only" BEFORE UPDATE OR DELETE ON "usage_events"
	FOR EACH ROW EXECUTE FUNCTION bluechip_refuse_change();

--> statement-breakpoint
-- What `bluechip_app` may do: read and write every table, but only add to the logs (`events`, `audit_log`,
-- `usage_events`): no update, delete or truncate, so even code that bypasses the append-only triggers can't edit history.
GRANT USAGE ON SCHEMA public TO bluechip_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO bluechip_app;
--> statement-breakpoint
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO bluechip_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO bluechip_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO bluechip_app;
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON "events", "audit_log", "usage_events" FROM bluechip_app;
--> statement-breakpoint
-- A month's partition of a log, made as the owner: the server can't create tables, only ask for the logs' months.
CREATE FUNCTION bluechip_ensure_partition(log text, suffix text, starts timestamptz, ends timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF log NOT IN ('events', 'audit_log', 'chain_events', 'usage_events') OR suffix !~ '^[0-9]{4}_[0-9]{2}$' THEN
    RAISE EXCEPTION 'not a log''s month: % %', log, suffix USING ERRCODE = 'invalid_parameter_value';
  END IF;
  EXECUTE format(
    'CREATE TABLE IF NOT EXISTS %I PARTITION OF %I FOR VALUES FROM (%L) TO (%L)',
    log || '_' || suffix, log, starts, ends
  );
END
$$;
--> statement-breakpoint
-- A month of a log dropped once it's archived, as the owner, and only past its retention: the server can never drop
-- recent history, whatever asks it to.
CREATE FUNCTION bluechip_drop_partition(log text, suffix text, kept_months integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  month date;
BEGIN
  IF log NOT IN ('events', 'audit_log', 'chain_events', 'usage_events') OR suffix !~ '^[0-9]{4}_[0-9]{2}$' THEN
    RAISE EXCEPTION 'not a log''s month: % %', log, suffix USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF kept_months < 13 THEN
    RAISE EXCEPTION 'a log is kept 13 months at least' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  month := to_date(suffix, 'YYYY_MM');
  IF month >= date_trunc('month', now() - make_interval(months => kept_months)) THEN
    RAISE EXCEPTION '%''s % is within its retention', log, suffix USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF to_regclass(log || '_' || suffix) IS NULL THEN
    RETURN false;
  END IF;
  EXECUTE format('ALTER TABLE %I DETACH PARTITION %I', log, log || '_' || suffix);
  EXECUTE format('DROP TABLE %I', log || '_' || suffix);
  RETURN true;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION bluechip_ensure_partition(text, text, timestamptz, timestamptz) FROM PUBLIC;
--> statement-breakpoint
REVOKE ALL ON FUNCTION bluechip_drop_partition(text, text, integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION bluechip_ensure_partition(text, text, timestamptz, timestamptz) TO bluechip_app;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION bluechip_drop_partition(text, text, integer) TO bluechip_app;
--> statement-breakpoint
-- `/health` reports the latest migration applied, as the server's own user (a member of `bluechip_app`): it may read
-- the migrations table, never change it.
GRANT USAGE ON SCHEMA drizzle TO bluechip_app;--> statement-breakpoint
GRANT SELECT ON drizzle.__drizzle_migrations TO bluechip_app;
