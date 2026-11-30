-- The server's role: what it may do with the app's tables, apart from the owner that runs migrations. It reads and
-- writes every table, but may only add to the logs (`events`, `audit_log`, `usage_events`): no update, delete or
-- truncate, so even code that bypasses the append-only triggers can't edit history. The server logs in as a user that
-- is a member of `bluechip_app` (`deploy/README.md`); migrations run as the owner.
DO $$
BEGIN
  CREATE ROLE bluechip_app NOLOGIN;
EXCEPTION WHEN duplicate_object THEN NULL;
END
$$;
--> statement-breakpoint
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
