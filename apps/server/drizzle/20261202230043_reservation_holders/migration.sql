ALTER TABLE "reservations" DROP CONSTRAINT "reservations_pkey";--> statement-breakpoint
ALTER TABLE "reservations" ADD COLUMN "signing_request_id" uuid;--> statement-breakpoint
ALTER TABLE "reservations" ALTER COLUMN "intent_id" DROP NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "reservations_intent_asset_idx" ON "reservations" ("intent_id","asset");--> statement-breakpoint
CREATE UNIQUE INDEX "reservations_signing_request_asset_idx" ON "reservations" ("signing_request_id","asset");--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_one_holder" CHECK (("intent_id" is null) <> ("signing_request_id" is null));