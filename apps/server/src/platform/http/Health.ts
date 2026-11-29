// Health for load balancers and Swarm: `/health/live` while the process runs, `/health/ready` when what its role needs
// answers (the app's database, the engine's and Valkey), and `/health` with the release and the latest migration, for
// humans.
import { sql } from "drizzle-orm"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import { release } from "../../config/Release.ts"
import { RoleConfig } from "../../config/Role.ts"
import { Database } from "../db/Database.ts"
import { EngineSql } from "../engine/Engine.ts"

const within = <A, E, R>(check: Effect.Effect<A, E, R>) =>
  check.pipe(Effect.timeout("2 seconds"), Effect.as(true), Effect.orElseSucceed(() => false))

/** `GET /health/live`: the process answers. */
export const LiveRoute = HttpRouter.add("GET", "/health/live", Effect.succeed(HttpServerResponse.text("ok")))

// The chain watch's heartbeat moves its cursors every 30 seconds; two minutes without means it is stuck or down.
const WATCH_STALE = "2 minutes"

/**
 * `GET /health/ready`: the stores answer, each within two seconds, and on `control` (and `all`) the chain watch has
 * moved its cursors lately (unless it is off, `CHAIN_WATCH_ENABLED=false`, or has never run).
 */
export const ReadyRoute = HttpRouter.add(
  "GET",
  "/health/ready",
  Effect.gen(function*() {
    const db = yield* Database
    const engine = yield* EngineSql
    const redis = yield* Redis.Redis
    const role = yield* RoleConfig
    const watching = (role === "control" || role === "all") &&
      (yield* Config.Boolean("CHAIN_WATCH_ENABLED").pipe(Config.withDefault(true)))
    const [database, engineDatabase, valkey, chainWatch] = yield* Effect.all([
      within(db.execute(sql`select 1`)),
      within(engine`select 1`),
      within(redis.send("PING")),
      watching
        ? db.execute<{ fresh: boolean | null }>(
          sql.raw(`select max(updated_at) > now() - interval '${WATCH_STALE}' as fresh from chain_watch_cursors`)
        ).pipe(
          Effect.timeout("2 seconds"),
          Effect.map((rows) => rows.rows[0]?.fresh !== false),
          Effect.orElseSucceed(() => false)
        )
        : Effect.succeed(true)
    ], { concurrency: "unbounded" })
    const ready = database && engineDatabase && valkey && chainWatch
    return HttpServerResponse.jsonUnsafe(
      { status: ready ? "ready" : "unavailable", database, engineDatabase, valkey, chainWatch },
      { status: ready ? 200 : 503 }
    )
  })
)

/** `GET /health`: process and database state, with the release and the latest migration applied. */
export const StatusRoute = HttpRouter.add(
  "GET",
  "/health",
  Effect.gen(function*() {
    const db = yield* Database
    const database = yield* db.execute<{ hash: string }>(
      sql`select hash from drizzle.__drizzle_migrations order by created_at desc limit 1`
    ).pipe(
      Effect.map((rows) => ({ ok: true, migration: rows.rows[0]?.hash ?? null })),
      Effect.orElseSucceed(() => ({ ok: false, migration: null }))
    )
    return HttpServerResponse.jsonUnsafe(
      { status: database.ok ? "ok" : "degraded", version: release, database },
      { status: database.ok ? 200 : 503 }
    )
  })
)

/** Every health route. */
export const HealthRoutes = Layer.mergeAll(LiveRoute, ReadyRoute, StatusRoute)
