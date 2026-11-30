-- Runs once, when the Postgres volume is created: tests get their own databases, so they never touch dev data, and
-- the durable engine its own (`cluster_*` tables), apart from the app's.
CREATE DATABASE bluechip_test OWNER bluechip;
CREATE DATABASE bluechip_engine OWNER bluechip;
CREATE DATABASE bluechip_engine_test OWNER bluechip;
