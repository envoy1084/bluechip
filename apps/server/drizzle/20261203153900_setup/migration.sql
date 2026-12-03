-- What the schema stands on, before any table: pgvector (the assistant's recall and the help center's knowledge;
-- Postgres runs on pgvector's image), the server's role and the function the logs' append-only triggers call.
CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
-- The server's role: it reads and writes the app's tables but may only add to the logs (post_setup grants it). The
-- server logs in as a user that is a member of it, which `bin/migrate.ts` makes from DATABASE_URL; migrations run as
-- the owner.
DO $$
BEGIN
  CREATE ROLE bluechip_app NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END
$$;
--> statement-breakpoint
-- The logs are append-only for everyone: their triggers refuse every update and delete, and truncation.
CREATE FUNCTION bluechip_refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
END
$$;
