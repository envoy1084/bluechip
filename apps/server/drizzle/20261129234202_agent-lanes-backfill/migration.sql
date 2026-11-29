-- Agents made before lanes: each its own lane in its account, in the order they were made.
UPDATE "agents" SET "lane" = numbered."lane"
FROM (
  SELECT "id", row_number() OVER (PARTITION BY "user_id" ORDER BY "created_at", "id") - 1 AS "lane" FROM "agents"
) AS numbered
WHERE "agents"."id" = numbered."id" AND "agents"."lane" IS NULL;
