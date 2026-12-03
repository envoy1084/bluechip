CREATE TABLE "accounts" (
	"user_id" uuid PRIMARY KEY,
	"address" text NOT NULL UNIQUE,
	"created_at" timestamp with time zone NOT NULL,
	"deployed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "activity_items" (
	"event_id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"ref_id" text NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_invites" (
	"code_hash" text PRIMARY KEY,
	"admin_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "admin_passkeys" (
	"id" uuid PRIMARY KEY,
	"admin_id" uuid NOT NULL,
	"credential_id" text NOT NULL UNIQUE,
	"cose_key" text NOT NULL,
	"public_key" text NOT NULL,
	"counter" integer NOT NULL,
	"transports" text[] NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"last_used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "admin_sessions" (
	"token_hash" text PRIMARY KEY,
	"admin_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admins" (
	"id" uuid PRIMARY KEY,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"removed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "agent_journal" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"agent_id" uuid NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"kind" text NOT NULL,
	"entry" text NOT NULL,
	"refs" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agent_sessions" (
	"id" uuid PRIMARY KEY,
	"agent_id" uuid NOT NULL,
	"spec" jsonb NOT NULL,
	"catalog" text NOT NULL,
	"config_pointer" text NOT NULL,
	"contracts_version" text NOT NULL,
	"trade_guard" text NOT NULL,
	"standard_rules" text NOT NULL,
	"session_hook" text NOT NULL,
	"moved_from_version" text,
	"moved_from_guard" text,
	"moved_from_rules" text,
	"moved_from_hook" text,
	"session_key" text NOT NULL,
	"permission_id" text,
	"grant" text,
	"valid_until" timestamp with time zone,
	"status" text NOT NULL,
	"user_op_hash" text,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"installed_at" timestamp with time zone,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "agent_templates" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"based_on" text,
	"spec" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "agents" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"template_id" text,
	"status" text NOT NULL,
	"paused" boolean DEFAULT false NOT NULL,
	"lane" integer NOT NULL,
	"current_session_id" uuid,
	"pending_session_id" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "assistant_cards" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"conversation_id" uuid,
	"card" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_heads" (
	"user_id" uuid PRIMARY KEY,
	"seq" integer NOT NULL,
	"hash" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_challenges" (
	"id" uuid PRIMARY KEY,
	"purpose" text NOT NULL,
	"challenge" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "automation_runs" (
	"id" uuid PRIMARY KEY,
	"automation_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"window_key" text NOT NULL,
	"fired_at" timestamp with time zone NOT NULL,
	"trigger_data" jsonb NOT NULL,
	"conditions" jsonb NOT NULL,
	"outcome" text NOT NULL,
	"reason" text NOT NULL,
	"intent_ids" text[] NOT NULL,
	"skip" jsonb,
	"notification_id" text
);
--> statement-breakpoint
CREATE TABLE "automation_state" (
	"automation_id" uuid PRIMARY KEY,
	"state" jsonb NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "automations" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"agent_id" uuid,
	"request_key" text NOT NULL,
	"name" text NOT NULL,
	"trigger" jsonb NOT NULL,
	"trigger_symbols" text[] DEFAULT '{}'::text[] NOT NULL,
	"conditions" jsonb NOT NULL,
	"action" jsonb NOT NULL,
	"settings" jsonb NOT NULL,
	"status" text NOT NULL,
	"next_run_at" timestamp with time zone,
	"fires" integer DEFAULT 0 NOT NULL,
	"last_fired_at" timestamp with time zone,
	"created_by" text NOT NULL,
	"created_from" uuid,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing_payments" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"plan" text NOT NULL,
	"period" text NOT NULL,
	"price" numeric(78,0) NOT NULL,
	"credit" numeric(78,0) NOT NULL,
	"amount" numeric(78,0) NOT NULL,
	"from" timestamp with time zone NOT NULL,
	"until" timestamp with time zone NOT NULL,
	"status" text NOT NULL,
	"user_op_hash" text NOT NULL,
	"tx_hash" text,
	"created_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "chain_watch_cursors" (
	"stream" text PRIMARY KEY,
	"block_number" bigint NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "channel_link_codes" (
	"code_hash" text PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "channel_links" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"platform" text NOT NULL,
	"external_user_id" text NOT NULL,
	"chat_id" text NOT NULL,
	"name" text,
	"conversation_id" uuid,
	"linked_at" timestamp with time zone NOT NULL,
	"unlinked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "chunks" (
	"id" uuid PRIMARY KEY,
	"document_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"section" text,
	"text" text NOT NULL,
	"model" text,
	"embedding" vector(1024),
	"text_search" tsvector GENERATED ALWAYS AS (setweight(to_tsvector('english', coalesce(section, '')), 'A') || to_tsvector('english', text)) STORED
);
--> statement-breakpoint
CREATE TABLE "conversation_summaries" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"conversation_id" uuid NOT NULL UNIQUE,
	"through_message_id" uuid NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"agent_id" uuid,
	"surface" text NOT NULL,
	"title" text,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY,
	"kind" text NOT NULL,
	"slug" text NOT NULL UNIQUE,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"hash" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "drift_history" (
	"agent_id" uuid,
	"user_id" uuid NOT NULL,
	"at" timestamp with time zone,
	"drift_bps" integer NOT NULL,
	"trigger_bps" integer NOT NULL,
	CONSTRAINT "drift_history_pkey" PRIMARY KEY("agent_id","at")
);
--> statement-breakpoint
CREATE TABLE "entitlement_overrides" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"key" text NOT NULL,
	"value" jsonb NOT NULL,
	"reason" text NOT NULL,
	"set_by" uuid NOT NULL,
	"until" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"removed_at" timestamp with time zone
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
CREATE TABLE "faucet_grants" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"account" text NOT NULL,
	"amount" numeric(78,0) NOT NULL,
	"tx_hash" text,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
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
CREATE TABLE "foreign_sessions" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"permission_id" text NOT NULL,
	"found_at" timestamp with time zone NOT NULL,
	"gone_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "gas_days" (
	"day" text PRIMARY KEY,
	"sponsored_usd" double precision DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gas_reservations" (
	"key" text PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"payer" text NOT NULL,
	"usd" double precision NOT NULL,
	"until" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "gas_settings" (
	"user_id" uuid PRIMARY KEY,
	"mode" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "intent_routes" (
	"intent_id" uuid PRIMARY KEY,
	"plan" jsonb NOT NULL,
	"built" jsonb NOT NULL,
	"planned_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "intents" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"agent_id" uuid,
	"session_id" uuid,
	"source" text NOT NULL,
	"source_id" text,
	"executor" text NOT NULL,
	"ask" boolean DEFAULT false NOT NULL,
	"dedupe_key" text NOT NULL,
	"leg" jsonb NOT NULL,
	"batch_id" text,
	"wave" integer,
	"reason" text NOT NULL,
	"lane" integer,
	"route" jsonb,
	"status" text NOT NULL,
	"decision" jsonb,
	"signing_request_id" uuid,
	"user_op_hash" text,
	"trade_id" uuid,
	"retry_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"updated_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_runs" (
	"id" uuid PRIMARY KEY,
	"task" text NOT NULL,
	"status" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone NOT NULL,
	"detail" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "judgments" (
	"id" uuid PRIMARY KEY,
	"run_id" uuid NOT NULL,
	"preset" text NOT NULL,
	"news_item_id" uuid,
	"headline" text NOT NULL,
	"model" text NOT NULL,
	"answer" jsonb NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ledger_adjustments" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"asset" text NOT NULL,
	"reason" text NOT NULL,
	"amount" numeric(78,0) NOT NULL,
	"price" numeric(78,0),
	"value" numeric(78,0) NOT NULL,
	"block_number" numeric(78,0) NOT NULL,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lot_closings" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"symbol" text NOT NULL,
	"lot_id" uuid,
	"trade_id" uuid,
	"adjustment_id" uuid,
	"agent_id" uuid,
	"shares" numeric(78,0) NOT NULL,
	"cost" numeric(78,0) NOT NULL,
	"proceeds" numeric(78,0) NOT NULL,
	"realised" numeric(78,0) NOT NULL,
	"closed_at" timestamp with time zone NOT NULL,
	"flagged" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lots" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"symbol" text NOT NULL,
	"agent_id" uuid,
	"trade_id" uuid,
	"adjustment_id" uuid,
	"shares" numeric(78,0) NOT NULL,
	"cost" numeric(78,0) NOT NULL,
	"remaining" numeric(78,0) NOT NULL,
	"remaining_cost" numeric(78,0) NOT NULL,
	"opened_at" timestamp with time zone NOT NULL,
	"closed_at" timestamp with time zone,
	"flagged" boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memories" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"agent_id" uuid,
	"kind" text NOT NULL,
	"text" text NOT NULL,
	"source" text NOT NULL,
	"confidence" double precision NOT NULL,
	"note" text,
	"message_id" uuid,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone NOT NULL,
	"last_used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "memory_uses" (
	"memory_id" uuid,
	"message_id" uuid,
	"at" timestamp with time zone NOT NULL,
	CONSTRAINT "memory_uses_pkey" PRIMARY KEY("memory_id","message_id")
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" uuid PRIMARY KEY,
	"conversation_id" uuid NOT NULL,
	"role" text NOT NULL,
	"parts" jsonb NOT NULL,
	"model" text,
	"context" text,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"cache_read_tokens" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news_items" (
	"id" uuid PRIMARY KEY,
	"source" text NOT NULL,
	"source_id" text NOT NULL,
	"symbols" text[] NOT NULL,
	"headline" text NOT NULL,
	"summary" text NOT NULL,
	"url" text,
	"published_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"handled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "notification_deliveries" (
	"id" uuid PRIMARY KEY,
	"notification_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"status" text NOT NULL,
	"error" text,
	"at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_rules" (
	"user_id" uuid,
	"kind" text,
	"channels" text[] NOT NULL,
	"digest" boolean DEFAULT false NOT NULL,
	CONSTRAINT "notification_rules_pkey" PRIMARY KEY("user_id","kind")
);
--> statement-breakpoint
CREATE TABLE "notification_settings" (
	"user_id" uuid PRIMARY KEY,
	"quiet_hours" jsonb
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"severity" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"link" text,
	"subject_type" text,
	"subject_id" text,
	"dedupe_key" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "passkeys" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"credential_id" text NOT NULL UNIQUE,
	"cose_key" text NOT NULL,
	"public_key" text NOT NULL,
	"counter" integer NOT NULL,
	"transports" text[] NOT NULL,
	"label" text,
	"synced" boolean DEFAULT false NOT NULL,
	"role" text DEFAULT 'owner' NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"user_op_hash" text,
	"created_at" timestamp with time zone NOT NULL,
	"last_used_at" timestamp with time zone,
	"removed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "pnl_daily" (
	"user_id" uuid NOT NULL,
	"day" date NOT NULL,
	"symbol" text NOT NULL,
	"agent_id" uuid,
	"realised" numeric(78,0) NOT NULL,
	"unrealised" numeric(78,0),
	"fees" numeric(78,0) NOT NULL,
	"bluechip_fees" numeric(78,0) DEFAULT '0' NOT NULL,
	"slippage" numeric(78,0) NOT NULL,
	"gas_wei" numeric(78,0) NOT NULL,
	"trades" integer NOT NULL,
	CONSTRAINT "pnl_daily_user_day_symbol_agent_key" UNIQUE NULLS NOT DISTINCT("user_id","day","symbol","agent_id")
);
--> statement-breakpoint
CREATE TABLE "portfolio_due" (
	"user_id" uuid PRIMARY KEY,
	"due_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portfolio_snapshots" (
	"user_id" uuid,
	"at" timestamp with time zone,
	"value" numeric(78,0) NOT NULL,
	"cash" numeric(78,0) NOT NULL,
	CONSTRAINT "portfolio_snapshots_pkey" PRIMARY KEY("user_id","at")
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"endpoint" text NOT NULL UNIQUE,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"device" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recall_entries" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"agent_id" uuid,
	"kind" text NOT NULL,
	"memory_id" uuid UNIQUE,
	"message_id" uuid UNIQUE,
	"summary_id" uuid UNIQUE,
	"journal_id" uuid UNIQUE,
	"conversation_id" uuid,
	"text" text NOT NULL,
	"importance" double precision NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"model" text,
	"embedding" vector(1024),
	"text_search" tsvector GENERATED ALWAYS AS (to_tsvector('english', text)) STORED
);
--> statement-breakpoint
CREATE TABLE "reconciliation_cursors" (
	"user_id" uuid PRIMARY KEY,
	"block_number" numeric(78,0) NOT NULL,
	"checked_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reconciliation_due" (
	"user_id" uuid PRIMARY KEY,
	"due_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recovery_keys" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"passkey_id" uuid NOT NULL,
	"guard_address" text NOT NULL,
	"guard_key" text NOT NULL,
	"status" text NOT NULL,
	"user_op_hash" text,
	"created_at" timestamp with time zone NOT NULL,
	"locked_at" timestamp with time zone,
	"removed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "recovery_requests" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"recovery_key_id" uuid NOT NULL,
	"new_passkey_id" uuid NOT NULL,
	"calls" jsonb NOT NULL,
	"status" text NOT NULL,
	"signing" text,
	"user_operation" jsonb,
	"hash" text,
	"signing_expires_at" timestamp with time zone,
	"user_op_hash" text,
	"requested_at" timestamp with time zone NOT NULL,
	"executable_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_from" text,
	"executed_at" timestamp with time zone,
	"executed_by" uuid
);
--> statement-breakpoint
CREATE TABLE "reservations" (
	"intent_id" uuid,
	"signing_request_id" uuid,
	"user_id" uuid NOT NULL,
	"asset" text NOT NULL,
	"amount" numeric(78,0) NOT NULL,
	"until" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "reservations_one_holder" CHECK (("intent_id" is null) <> ("signing_request_id" is null))
);
--> statement-breakpoint
CREATE TABLE "session_keys" (
	"address" text PRIMARY KEY,
	"agent_id" uuid NOT NULL,
	"ciphertext" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL UNIQUE,
	"passkey_id" uuid,
	"scope" text DEFAULT 'account' NOT NULL,
	"device" text DEFAULT 'A browser' NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "signing_requests" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"request_id" text NOT NULL,
	"kind" text NOT NULL,
	"payload" jsonb NOT NULL,
	"user_operation" jsonb NOT NULL,
	"hash" text NOT NULL,
	"deploys_account" boolean NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "switches" (
	"name" text PRIMARY KEY,
	"on" boolean NOT NULL,
	"stocks" jsonb NOT NULL,
	"reason" text,
	"changed_by" uuid,
	"changed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trades" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"intent_id" uuid,
	"agent_id" uuid,
	"source" text DEFAULT 'owner' NOT NULL,
	"symbol" text NOT NULL,
	"side" text NOT NULL,
	"switch_to" text,
	"status" text NOT NULL,
	"usdc" numeric(78,0) NOT NULL,
	"shares" numeric(78,0) NOT NULL,
	"price" numeric(78,0) NOT NULL,
	"reference" numeric(78,0) NOT NULL,
	"reference_status" text NOT NULL,
	"gap_bps" integer NOT NULL,
	"user_op_hash" text,
	"tx_hash" text,
	"fee" numeric(78,0),
	"bluechip_fee" numeric(78,0) DEFAULT '0' NOT NULL,
	"fee_bps" integer DEFAULT 0 NOT NULL,
	"slippage" numeric(78,0),
	"gas_wei" numeric(78,0),
	"gas_paid_by" text,
	"created_at" timestamp with time zone NOT NULL,
	"settled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "transfers" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"asset" text NOT NULL,
	"amount" numeric(78,0) NOT NULL,
	"from" text NOT NULL,
	"to" text NOT NULL,
	"status" text NOT NULL,
	"user_op_hash" text,
	"tx_hash" text,
	"created_at" timestamp with time zone NOT NULL,
	"settled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "usage_budgets" (
	"user_id" uuid,
	"day" date,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"cost_micros" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "usage_budgets_pkey" PRIMARY KEY("user_id","day")
);
--> statement-breakpoint
CREATE TABLE "usage_counters" (
	"user_id" uuid,
	"meter" text,
	"period" text,
	"total" double precision NOT NULL,
	CONSTRAINT "usage_counters_pkey" PRIMARY KEY("user_id","meter","period")
);
--> statement-breakpoint
CREATE TABLE "user_operations" (
	"hash" text PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"account" text NOT NULL,
	"lane" integer,
	"nonce" numeric(78,0) NOT NULL,
	"kind" text NOT NULL,
	"payer" text NOT NULL,
	"max_usd" double precision NOT NULL,
	"cost_usd" double precision,
	"billed_usd" double precision,
	"billed_at" timestamp with time zone,
	"status" text NOT NULL,
	"reason" text,
	"tx_hash" text,
	"block_number" numeric(78,0),
	"created_at" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "user_plans" (
	"id" uuid PRIMARY KEY,
	"user_id" uuid NOT NULL,
	"plan" text NOT NULL,
	"version" integer NOT NULL,
	"source" text NOT NULL,
	"reason" text,
	"from" timestamp with time zone NOT NULL,
	"until" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY,
	"display_name" text,
	"eligibility" text DEFAULT 'unknown' NOT NULL,
	"time_zone" text,
	"assistant_model" text,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "accounts_created_at_idx" ON "accounts" ("created_at");--> statement-breakpoint
CREATE INDEX "activity_items_user_at_idx" ON "activity_items" ("user_id","at");--> statement-breakpoint
CREATE INDEX "admin_passkeys_admin_idx" ON "admin_passkeys" ("admin_id");--> statement-breakpoint
CREATE INDEX "admin_sessions_admin_idx" ON "admin_sessions" ("admin_id");--> statement-breakpoint
CREATE INDEX "agent_journal_agent_at_idx" ON "agent_journal" ("agent_id","at");--> statement-breakpoint
CREATE INDEX "agent_sessions_agent_created_at_idx" ON "agent_sessions" ("agent_id","created_at");--> statement-breakpoint
CREATE INDEX "agent_templates_user_created_at_idx" ON "agent_templates" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "agents_user_created_at_idx" ON "agents" ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "agents_user_lane_idx" ON "agents" ("user_id","lane");--> statement-breakpoint
CREATE INDEX "assistant_cards_user_idx" ON "assistant_cards" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "automation_runs_automation_window_idx" ON "automation_runs" ("automation_id","window_key");--> statement-breakpoint
CREATE INDEX "automation_runs_automation_fired_at_idx" ON "automation_runs" ("automation_id","fired_at");--> statement-breakpoint
CREATE UNIQUE INDEX "automations_user_request_key_idx" ON "automations" ("user_id","request_key");--> statement-breakpoint
CREATE INDEX "automations_user_created_at_idx" ON "automations" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "automations_status_next_run_at_idx" ON "automations" ("status","next_run_at");--> statement-breakpoint
CREATE INDEX "automations_trigger_symbols_idx" ON "automations" USING gin ("trigger_symbols");--> statement-breakpoint
CREATE INDEX "billing_payments_user_until_idx" ON "billing_payments" ("user_id","until");--> statement-breakpoint
CREATE INDEX "channel_link_codes_user_idx" ON "channel_link_codes" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "channel_links_linked_chat_idx" ON "channel_links" ("platform","chat_id") WHERE unlinked_at is null;--> statement-breakpoint
CREATE INDEX "channel_links_user_idx" ON "channel_links" ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "chunks_document_position_idx" ON "chunks" ("document_id","position");--> statement-breakpoint
CREATE INDEX "chunks_text_search_idx" ON "chunks" USING gin ("text_search");--> statement-breakpoint
CREATE INDEX "conversations_user_updated_at_idx" ON "conversations" ("user_id","updated_at");--> statement-breakpoint
CREATE INDEX "entitlement_overrides_user_idx" ON "entitlement_overrides" ("user_id");--> statement-breakpoint
CREATE INDEX "exports_user_idx" ON "exports" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "faucet_grants_user_created_at_idx" ON "faucet_grants" ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "feedback_dedupe_key_idx" ON "feedback" ("dedupe_key");--> statement-breakpoint
CREATE INDEX "feedback_user_created_at_idx" ON "feedback" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "feedback_status_created_at_idx" ON "feedback" ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "foreign_sessions_user_permission_idx" ON "foreign_sessions" ("user_id","permission_id");--> statement-breakpoint
CREATE INDEX "gas_reservations_user_idx" ON "gas_reservations" ("user_id","payer");--> statement-breakpoint
CREATE UNIQUE INDEX "intents_user_dedupe_key_idx" ON "intents" ("user_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "intents_user_created_at_idx" ON "intents" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "intents_agent_created_at_idx" ON "intents" ("agent_id","created_at");--> statement-breakpoint
CREATE INDEX "intents_status_idx" ON "intents" ("status");--> statement-breakpoint
CREATE INDEX "intents_batch_idx" ON "intents" ("batch_id","wave");--> statement-breakpoint
CREATE INDEX "job_runs_task_started_at_idx" ON "job_runs" ("task","started_at");--> statement-breakpoint
CREATE INDEX "judgments_run_idx" ON "judgments" ("run_id");--> statement-breakpoint
CREATE INDEX "ledger_adjustments_user_asset_idx" ON "ledger_adjustments" ("user_id","asset");--> statement-breakpoint
CREATE INDEX "lot_closings_user_closed_at_idx" ON "lot_closings" ("user_id","closed_at");--> statement-breakpoint
CREATE INDEX "lots_user_symbol_idx" ON "lots" ("user_id","symbol");--> statement-breakpoint
CREATE INDEX "memories_user_created_at_idx" ON "memories" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "messages_conversation_created_at_idx" ON "messages" ("conversation_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "news_items_source_id_idx" ON "news_items" ("source","source_id");--> statement-breakpoint
CREATE INDEX "news_items_published_at_idx" ON "news_items" ("published_at");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_deliveries_channel_idx" ON "notification_deliveries" ("notification_id","channel");--> statement-breakpoint
CREATE UNIQUE INDEX "notifications_user_dedupe_key_idx" ON "notifications" ("user_id","dedupe_key");--> statement-breakpoint
CREATE INDEX "notifications_user_id_idx" ON "notifications" ("user_id","id");--> statement-breakpoint
CREATE INDEX "recall_entries_user_kind_idx" ON "recall_entries" ("user_id","kind");--> statement-breakpoint
CREATE INDEX "recall_entries_embedding_idx" ON "recall_entries" USING hnsw ("embedding" vector_cosine_ops);--> statement-breakpoint
CREATE INDEX "recall_entries_text_search_idx" ON "recall_entries" USING gin ("text_search");--> statement-breakpoint
CREATE UNIQUE INDEX "reservations_intent_asset_idx" ON "reservations" ("intent_id","asset");--> statement-breakpoint
CREATE UNIQUE INDEX "reservations_signing_request_asset_idx" ON "reservations" ("signing_request_id","asset");--> statement-breakpoint
CREATE INDEX "reservations_user_asset_idx" ON "reservations" ("user_id","asset");--> statement-breakpoint
CREATE UNIQUE INDEX "signing_requests_user_request_idx" ON "signing_requests" ("user_id","request_id");--> statement-breakpoint
CREATE INDEX "trades_user_created_at_idx" ON "trades" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "transfers_user_created_at_idx" ON "transfers" ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "user_operations_account_status_idx" ON "user_operations" ("account","status");--> statement-breakpoint
CREATE INDEX "user_plans_user_idx" ON "user_plans" ("user_id","from");--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "admin_invites" ADD CONSTRAINT "admin_invites_admin_id_admins_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admins"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "admin_passkeys" ADD CONSTRAINT "admin_passkeys_admin_id_admins_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admins"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_admin_id_admins_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "admins"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "agent_journal" ADD CONSTRAINT "agent_journal_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "agent_journal" ADD CONSTRAINT "agent_journal_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "agent_sessions" ADD CONSTRAINT "agent_sessions_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "agent_templates" ADD CONSTRAINT "agent_templates_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "agents" ADD CONSTRAINT "agents_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assistant_cards" ADD CONSTRAINT "assistant_cards_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "assistant_cards" ADD CONSTRAINT "assistant_cards_conversation_id_conversations_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "automation_runs" ADD CONSTRAINT "automation_runs_automation_id_automations_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "automations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "automation_runs" ADD CONSTRAINT "automation_runs_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "automation_state" ADD CONSTRAINT "automation_state_automation_id_automations_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "automations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "automations" ADD CONSTRAINT "automations_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "automations" ADD CONSTRAINT "automations_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "billing_payments" ADD CONSTRAINT "billing_payments_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "channel_link_codes" ADD CONSTRAINT "channel_link_codes_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "channel_links" ADD CONSTRAINT "channel_links_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "channel_links" ADD CONSTRAINT "channel_links_conversation_id_conversations_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "chunks" ADD CONSTRAINT "chunks_document_id_documents_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conversation_summaries" ADD CONSTRAINT "conversation_summaries_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conversation_summaries" ADD CONSTRAINT "conversation_summaries_conversation_id_conversations_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conversation_summaries" ADD CONSTRAINT "conversation_summaries_through_message_id_messages_id_fkey" FOREIGN KEY ("through_message_id") REFERENCES "messages"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "drift_history" ADD CONSTRAINT "drift_history_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "drift_history" ADD CONSTRAINT "drift_history_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "entitlement_overrides" ADD CONSTRAINT "entitlement_overrides_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "exports" ADD CONSTRAINT "exports_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "faucet_grants" ADD CONSTRAINT "faucet_grants_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "foreign_sessions" ADD CONSTRAINT "foreign_sessions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "gas_reservations" ADD CONSTRAINT "gas_reservations_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "gas_settings" ADD CONSTRAINT "gas_settings_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "intent_routes" ADD CONSTRAINT "intent_routes_intent_id_intents_id_fkey" FOREIGN KEY ("intent_id") REFERENCES "intents"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "intents" ADD CONSTRAINT "intents_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "intents" ADD CONSTRAINT "intents_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "judgments" ADD CONSTRAINT "judgments_run_id_automation_runs_id_fkey" FOREIGN KEY ("run_id") REFERENCES "automation_runs"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "ledger_adjustments" ADD CONSTRAINT "ledger_adjustments_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "lot_closings" ADD CONSTRAINT "lot_closings_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "lot_closings" ADD CONSTRAINT "lot_closings_lot_id_lots_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "lots"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "lot_closings" ADD CONSTRAINT "lot_closings_trade_id_trades_id_fkey" FOREIGN KEY ("trade_id") REFERENCES "trades"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "lot_closings" ADD CONSTRAINT "lot_closings_adjustment_id_ledger_adjustments_id_fkey" FOREIGN KEY ("adjustment_id") REFERENCES "ledger_adjustments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "lot_closings" ADD CONSTRAINT "lot_closings_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "lots" ADD CONSTRAINT "lots_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "lots" ADD CONSTRAINT "lots_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "lots" ADD CONSTRAINT "lots_trade_id_trades_id_fkey" FOREIGN KEY ("trade_id") REFERENCES "trades"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "lots" ADD CONSTRAINT "lots_adjustment_id_ledger_adjustments_id_fkey" FOREIGN KEY ("adjustment_id") REFERENCES "ledger_adjustments"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "memories" ADD CONSTRAINT "memories_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "memories" ADD CONSTRAINT "memories_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "memories" ADD CONSTRAINT "memories_message_id_messages_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "memory_uses" ADD CONSTRAINT "memory_uses_memory_id_memories_id_fkey" FOREIGN KEY ("memory_id") REFERENCES "memories"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "memory_uses" ADD CONSTRAINT "memory_uses_message_id_messages_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_notification_id_notifications_id_fkey" FOREIGN KEY ("notification_id") REFERENCES "notifications"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notification_rules" ADD CONSTRAINT "notification_rules_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "passkeys" ADD CONSTRAINT "passkeys_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pnl_daily" ADD CONSTRAINT "pnl_daily_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "pnl_daily" ADD CONSTRAINT "pnl_daily_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "portfolio_due" ADD CONSTRAINT "portfolio_due_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "portfolio_snapshots" ADD CONSTRAINT "portfolio_snapshots_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recall_entries" ADD CONSTRAINT "recall_entries_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recall_entries" ADD CONSTRAINT "recall_entries_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "recall_entries" ADD CONSTRAINT "recall_entries_memory_id_memories_id_fkey" FOREIGN KEY ("memory_id") REFERENCES "memories"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recall_entries" ADD CONSTRAINT "recall_entries_message_id_messages_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recall_entries" ADD CONSTRAINT "recall_entries_summary_id_conversation_summaries_id_fkey" FOREIGN KEY ("summary_id") REFERENCES "conversation_summaries"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recall_entries" ADD CONSTRAINT "recall_entries_journal_id_agent_journal_id_fkey" FOREIGN KEY ("journal_id") REFERENCES "agent_journal"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recall_entries" ADD CONSTRAINT "recall_entries_conversation_id_conversations_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reconciliation_cursors" ADD CONSTRAINT "reconciliation_cursors_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reconciliation_due" ADD CONSTRAINT "reconciliation_due_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recovery_keys" ADD CONSTRAINT "recovery_keys_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recovery_keys" ADD CONSTRAINT "recovery_keys_passkey_id_passkeys_id_fkey" FOREIGN KEY ("passkey_id") REFERENCES "passkeys"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recovery_requests" ADD CONSTRAINT "recovery_requests_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recovery_requests" ADD CONSTRAINT "recovery_requests_recovery_key_id_recovery_keys_id_fkey" FOREIGN KEY ("recovery_key_id") REFERENCES "recovery_keys"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recovery_requests" ADD CONSTRAINT "recovery_requests_new_passkey_id_passkeys_id_fkey" FOREIGN KEY ("new_passkey_id") REFERENCES "passkeys"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "recovery_requests" ADD CONSTRAINT "recovery_requests_executed_by_sessions_id_fkey" FOREIGN KEY ("executed_by") REFERENCES "sessions"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_intent_id_intents_id_fkey" FOREIGN KEY ("intent_id") REFERENCES "intents"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "session_keys" ADD CONSTRAINT "session_keys_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_passkey_id_passkeys_id_fkey" FOREIGN KEY ("passkey_id") REFERENCES "passkeys"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "signing_requests" ADD CONSTRAINT "signing_requests_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "trades" ADD CONSTRAINT "trades_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "trades" ADD CONSTRAINT "trades_intent_id_intents_id_fkey" FOREIGN KEY ("intent_id") REFERENCES "intents"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "trades" ADD CONSTRAINT "trades_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "transfers" ADD CONSTRAINT "transfers_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "usage_budgets" ADD CONSTRAINT "usage_budgets_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "usage_counters" ADD CONSTRAINT "usage_counters_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "user_operations" ADD CONSTRAINT "user_operations_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "user_plans" ADD CONSTRAINT "user_plans_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;