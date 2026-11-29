CREATE TABLE "intent_routes" (
	"intent_id" uuid PRIMARY KEY,
	"plan" jsonb NOT NULL,
	"built" jsonb NOT NULL,
	"planned_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reservations" (
	"intent_id" uuid,
	"user_id" uuid NOT NULL,
	"asset" text,
	"amount" numeric(78,0) NOT NULL,
	"until" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "reservations_pkey" PRIMARY KEY("intent_id","asset")
);
--> statement-breakpoint
ALTER TABLE "intents" ADD COLUMN "lane" integer;--> statement-breakpoint
ALTER TABLE "intents" ADD COLUMN "route" jsonb;--> statement-breakpoint
CREATE INDEX "reservations_user_asset_idx" ON "reservations" ("user_id","asset");--> statement-breakpoint
ALTER TABLE "intent_routes" ADD CONSTRAINT "intent_routes_intent_id_intents_id_fkey" FOREIGN KEY ("intent_id") REFERENCES "intents"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_intent_id_intents_id_fkey" FOREIGN KEY ("intent_id") REFERENCES "intents"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;