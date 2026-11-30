// Valkey, through Effect's `Redis` service (node-redis underneath, which Valkey speaks): rate-limit buckets, the latest
// prices, idempotent replies, switches' cache and live fanout. Everything in it can be rebuilt, so it isn't backed up.
// The process needs it to start, as it needs Postgres; afterwards the client reconnects on its own.
import * as NodeRedis from "@effect/platform-node/NodeRedis"
import * as Config from "effect/Config"

/** Keys and channels bluechip uses, under one prefix so a shared Valkey can hold other apps' too. */
export const VALKEY_PREFIX = "bluechip:"

/** Valkey at `VALKEY_URL` (`redis://localhost:6379` in development). */
export const ValkeyLive = NodeRedis.layerConfig({
  url: Config.String("VALKEY_URL").pipe(Config.withDefault("redis://localhost:6379"))
})
