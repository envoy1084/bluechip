CREATE TABLE "erc8004_listings" (
	"chain_id" integer,
	"registry" text,
	"token_id" text,
	"agent_id" uuid NOT NULL,
	"listed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "erc8004_listings_pkey" PRIMARY KEY("chain_id","registry","token_id")
);
--> statement-breakpoint
ALTER TABLE "erc8004_listings" ADD CONSTRAINT "erc8004_listings_agent_id_agents_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "agents"("id") ON DELETE CASCADE;