ALTER TABLE "agents" ALTER COLUMN "lane" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "agents_user_lane_idx" ON "agents" ("user_id","lane");