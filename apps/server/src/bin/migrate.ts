import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { LoggingLive } from "../config/Logging.ts"
import { Database } from "../platform/db/Database.ts"
import { EventPartitions } from "../platform/eventlog/Partitions.ts"

// Applies every pending migration in `drizzle/` as the tables' owner (MIGRATION_DATABASE_URL, else DATABASE_URL), makes the logs' partitions for this month and the
// next ones (before anything writes, so no month's rows start in the default partition), then exits.
const program = Effect.gen(function*() {
  yield* (yield* EventPartitions).ensure
  yield* Effect.logInfo("Database is migrated to the latest schema")
})

NodeRuntime.runMain(
  program.pipe(
    Effect.provide(EventPartitions.layer.pipe(Layer.provideMerge(Database.layerMigrated), Layer.provide(LoggingLive)))
  )
)
