import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import { sql } from "drizzle-orm"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import { LoggingLive } from "../config/Logging.ts"
import { Database } from "../platform/db/Database.ts"
import { EventPartitions } from "../platform/eventlog/Partitions.ts"

// Sets the database up from nothing, so a deployment needs no psql: applies every pending migration in `drizzle/` as
// the tables' owner (MIGRATION_DATABASE_URL, else DATABASE_URL), makes the engine's database (ENGINE_DATABASE_URL's)
// when it's missing, and the server's own user (DATABASE_URL's, when it isn't the owner) as a member of `bluechip_app`
// with the URL's password, kept in step with it. Then it makes the logs' partitions for this month and the next ones
// (before anything writes, so no month's rows start in the default partition), and exits.
const program = Effect.gen(function*() {
  const db = yield* Database
  const owner = new URL(Redacted.value(
    yield* Config.Redacted("MIGRATION_DATABASE_URL").pipe(Config.orElse(() => Config.Redacted("DATABASE_URL")))
  ))
  const server = new URL(Redacted.value(yield* Config.Redacted("DATABASE_URL")))
  const engine = yield* Config.Redacted("ENGINE_DATABASE_URL").pipe(Config.option)

  if (engine._tag === "Some") {
    const name = decodeURIComponent(new URL(Redacted.value(engine.value)).pathname.slice(1))
    const found = yield* db.execute(sql`select 1 from pg_database where datname = ${name}::text`)
    if (found.rows.length === 0) {
      // CREATE DATABASE takes no parameters: Postgres quotes the name itself.
      const create = yield* db.execute<{ statement: string }>(
        sql`select format('CREATE DATABASE %I OWNER %I', ${name}::text, ${
          decodeURIComponent(owner.username)
        }::text) as statement`
      )
      yield* db.execute(sql.raw(create.rows[0]!.statement))
      yield* Effect.logInfo(`Made the engine's database ${name}`)
    }
  }

  const user = decodeURIComponent(server.username)
  if (user !== "" && user !== decodeURIComponent(owner.username)) {
    const exists = (yield* db.execute(sql`select 1 from pg_roles where rolname = ${user}::text`)).rows.length > 0
    // Its password is set whether the user is new or not, so changing DATABASE_URL's password is enough to rotate it.
    const statements = yield* db.execute<{ login: string; member: string }>(sql`select
      format(${exists ? "ALTER ROLE %I LOGIN PASSWORD %L" : "CREATE ROLE %I LOGIN PASSWORD %L"}::text, ${user}::text, ${
      decodeURIComponent(server.password)
    }::text) as login,
      format('GRANT bluechip_app TO %I', ${user}::text) as member`)
    yield* db.execute(sql.raw(statements.rows[0]!.login))
    yield* db.execute(sql.raw(statements.rows[0]!.member))
    yield* Effect.logInfo(`The server's user ${user} is ${exists ? "up to date" : "made"}, a member of bluechip_app`)
  }

  yield* (yield* EventPartitions).ensure
  yield* Effect.logInfo("Database is migrated to the latest schema")
})

NodeRuntime.runMain(
  program.pipe(
    Effect.provide(EventPartitions.layer.pipe(Layer.provideMerge(Database.layerMigrated), Layer.provide(LoggingLive)))
  )
)
