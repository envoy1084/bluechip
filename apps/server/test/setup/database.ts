import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { execFileSync } from "node:child_process"
import * as Path from "node:path"
import { Database } from "../../src/platform/db/Database.ts"
import { EventPartitions } from "../../src/platform/eventlog/Partitions.ts"
import { testDatabaseUrl } from "../utils/TestConfig.ts"

// New test databases every run, then migrated once, so test files share them and run in parallel and the logs'
// partitions exist before any test writes. Nothing is left from the run before: a sweep over every account (the chain
// watch's first pass) would otherwise grow with every run.
export default async () => {
  for (const database of ["bluechip_test", "bluechip_engine_test"]) {
    for (
      const sql of [`DROP DATABASE IF EXISTS ${database} WITH (FORCE)`, `CREATE DATABASE ${database} OWNER bluechip`]
    ) {
      execFileSync("docker", [
        "compose",
        "exec",
        "-T",
        "postgres",
        "psql",
        "-U",
        "bluechip",
        "-d",
        "postgres",
        "-c",
        sql
      ], {
        cwd: Path.join(import.meta.dirname, "../../../.."),
        stdio: "pipe"
      })
    }
  }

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
