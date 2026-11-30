-- `/health` reports the latest migration applied, as the server's own user (a member of `bluechip_app`): it may read
-- the migrations table, never change it.
GRANT USAGE ON SCHEMA drizzle TO bluechip_app;--> statement-breakpoint
GRANT SELECT ON drizzle.__drizzle_migrations TO bluechip_app;
