import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Database } from "../../src/platform/db/Database.ts"
import { EventPartitions } from "../../src/platform/eventlog/Partitions.ts"
import { testDatabaseUrl } from "../utils/TestConfig.ts"

// Migrates the test database once per run, so test files share it and run in parallel, and makes the logs' partitions
// before any test writes.
export default async () => {
  await Effect.runPromise(
    Effect.gen(function*() {
      yield* (yield* EventPartitions).ensure
    }).pipe(
      Effect.provide(EventPartitions.layer.pipe(Layer.provide(Database.layerMigrated))),
      Effect.asVoid,
      Effect.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ DATABASE_URL: testDatabaseUrl })))
    )
  )
}
