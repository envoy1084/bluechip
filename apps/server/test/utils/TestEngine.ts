// Runners of the engine for tests: each on a free port, with tables of the test's own (a prefix), so runners from other
// test files never share its shards. Its tables are dropped when the scope closes.
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import { createServer } from "node:net"
import type { Role } from "../../src/config/Role.ts"
import { engineLayer, EngineSql } from "../../src/platform/engine/Engine.ts"
import { testEngineDatabaseUrl } from "./TestConfig.ts"

/** A port nothing listens on now. */
export const freePort = Effect.callback<number>((resume) => {
  const server = createServer()
  server.listen(0, () => {
    const address = server.address()
    const port = typeof address === "object" && address !== null ? address.port : 0
    server.close(() => resume(Effect.succeed(port)))
  })
})

/**
 * A runner of `role` on its own port, on tables prefixed `prefix`, with 16 shards a group (fast to hand around) unless
 * `shardsPerGroup` says.
 */
export const testRunner = (role: Role, prefix: string, shardsPerGroup = 16) =>
  Layer.unwrap(Effect.map(freePort, (port) =>
    Layer.fresh(engineLayer({
      role,
      databaseUrl: Redacted.make(testEngineDatabaseUrl),
      host: "localhost",
      port,
      shardsPerGroup,
      tablePrefix: prefix
    }))))

/** Drops the engine tables prefixed `prefix` when the scope closes. */
export const dropEngineTables = (prefix: string) =>
  Layer.effectDiscard(Effect.addFinalizer(() =>
    Effect.gen(function*() {
      const sql = yield* EngineSql
      const tables = yield* sql<{ readonly tablename: string }>`
        select tablename from pg_tables where schemaname = 'public' and tablename like ${`${prefix}_%`}
      `
      for (const { tablename } of tables) yield* sql.unsafe(`drop table if exists "${tablename}" cascade`)
    }).pipe(Effect.ignore)
  )).pipe(Layer.provide(testRunner("api", prefix)))
