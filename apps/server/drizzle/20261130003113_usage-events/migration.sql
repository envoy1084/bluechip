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
