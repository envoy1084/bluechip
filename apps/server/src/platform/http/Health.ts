// Health for load balancers and Swarm: `/health/live` while the process runs, `/health/ready` when what its role needs
// answers (the app's database, the engine's and Valkey), and `/health` with the release and the latest migration, for
// humans.
import { sql } from "drizzle-orm"
import * as Effect from "effect/Effect"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Layer from "effect/Layer"
import * as Redis from "effect/persistence/Redis"
import { release } from "../../config/Release.ts"
import { Database } from "../db/Database.ts"
import { EngineSql } from "../engine/Engine.ts"

const within = <A, E, R>(check: Effect.Effect<A, E, R>) =>
  check.pipe(Effect.timeout("2 seconds"), Effect.as(true), Effect.orElseSucceed(() => false))

/** `GET /health/live`: the process answers. */
export const LiveRoute = HttpRouter.add("GET", "/health/live", Effect.succeed(HttpServerResponse.text("ok")))

/** `GET /health/ready`: the stores answer, each within two seconds. */
export const ReadyRoute = HttpRouter.add(
  "GET",
  "/health/ready",
  Effect.gen(function*() {
    const db = yield* Database
    const engine = yield* EngineSql
    const redis = yield* Redis.Redis
    const [database, engineDatabase, valkey] = yield* Effect.all([
      within(db.execute(sql`select 1`)),
      within(engine`select 1`),
      within(redis.send("PING"))
    ], { concurrency: "unbounded" })
    const ready = database && engineDatabase && valkey
    return HttpServerResponse.jsonUnsafe(
      { status: ready ? "ready" : "unavailable", database, engineDatabase, valkey },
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
