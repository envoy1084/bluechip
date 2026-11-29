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
