import * as NodeRuntime from "@effect/platform-node/NodeRuntime"
import * as PgClient from "@effect/sql-pg/PgClient"
import { sql } from "drizzle-orm"
import * as PgDrizzle from "drizzle-orm/effect-postgres"
import { migrate } from "drizzle-orm/effect-postgres/migrator"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import { LoggingLive } from "../config/Logging.ts"
import { Database, migrationsFolder } from "../platform/db/Database.ts"
import { relations } from "../platform/db/relations.ts"
import { EventPartitions } from "../platform/eventlog/Partitions.ts"

// Sets the database up from nothing, so a deployment needs no psql: makes the engine's database (ENGINE_DATABASE_URL's)
// when it's missing, applies every pending migration in `drizzle/` as the tables' owner (MIGRATION_DATABASE_URL, else
// DATABASE_URL), and makes the server's own user (DATABASE_URL's, when it isn't the owner) a member of `bluechip_app`
// with the URL's password, kept in step with it. Then it makes the logs' partitions for this month and the next ones
// (before anything writes, so no month's rows start in the default partition), and exits.
//
// Every copy of the server runs this at start. The migrations and the user are one transaction holding an advisory
// lock, so copies starting together take turns: the first migrates, the others find nothing left to do. A transaction's
// lock, since PgBouncer in transaction mode gives each transaction its own connection.
const program = Effect.gen(function*() {
  const db = yield* Database
  const owner = new URL(Redacted.value(
    yield* Config.Redacted("MIGRATION_DATABASE_URL").pipe(Config.orElse(() => Config.Redacted("DATABASE_URL")))
  ))
  const server = new URL(Redacted.value(yield* Config.Redacted("DATABASE_URL")))
  const engine = yield* Config.Redacted("ENGINE_DATABASE_URL").pipe(Config.option)

  if (engine._tag === "Some") {
    const name = decodeURIComponent(new URL(Redacted.value(engine.value)).pathname.slice(1))
    const exists = db.execute(sql`select 1 from pg_database where datname = ${name}::text`).pipe(
      Effect.map((found) => found.rows.length > 0)
    )
    if (!(yield* exists)) {
      // CREATE DATABASE takes no parameters (Postgres quotes the name itself) and runs outside a transaction, so
      // outside the lock: a copy that loses the race to make it finds it made.
      const create = yield* db.execute<{ statement: string }>(
        sql`select format('CREATE DATABASE %I OWNER %I', ${name}::text, ${
          decodeURIComponent(owner.username)
        }::text) as statement`
      )
      yield* db.execute(sql.raw(create.rows[0]!.statement)).pipe(
        Effect.catch((error) => Effect.flatMap(exists, (made) => made ? Effect.void : Effect.fail(error)))
      )
      yield* Effect.logInfo(`Made the engine's database ${name}`)
    }
  }

  yield* db.transaction(Effect.fnUntraced(function*(tx) {
    yield* tx.execute(sql`select pg_advisory_xact_lock(hashtext('bluechip.migrations'))`)
    yield* migrate(db, { migrationsFolder })

    const user = decodeURIComponent(server.username)
    if (user === "" || user === decodeURIComponent(owner.username)) return
    const exists = (yield* tx.execute(sql`select 1 from pg_roles where rolname = ${user}::text`)).rows.length > 0
    // Its password is set whether the user is new or not, so changing DATABASE_URL's password is enough to rotate it.
    const statements = yield* tx.execute<{ login: string; member: string }>(sql`select
      format(${exists ? "ALTER ROLE %I LOGIN PASSWORD %L" : "CREATE ROLE %I LOGIN PASSWORD %L"}::text, ${user}::text, ${
      decodeURIComponent(server.password)
    }::text) as login,
      format('GRANT bluechip_app TO %I', ${user}::text) as member`)
    yield* tx.execute(sql.raw(statements.rows[0]!.login))
    yield* tx.execute(sql.raw(statements.rows[0]!.member))
    yield* Effect.logInfo(`The server's user ${user} is ${exists ? "up to date" : "made"}, a member of bluechip_app`)
  }))

  yield* (yield* EventPartitions).ensure
  yield* Effect.logInfo("Database is migrated to the latest schema")
})

// The database as the tables' owner, not yet migrated: the program migrates it under its lock.
const OwnerDatabase = Layer.effect(Database, PgDrizzle.make({ relations })).pipe(
  Layer.provide(PgDrizzle.DefaultServices),
  Layer.provide(PgClient.layerConfig({
    url: Config.Redacted("MIGRATION_DATABASE_URL").pipe(Config.orElse(() => Config.Redacted("DATABASE_URL")))
  }))
)

NodeRuntime.runMain(
  program.pipe(
    Effect.provide(EventPartitions.layer.pipe(Layer.provideMerge(OwnerDatabase), Layer.provide(LoggingLive)))
  )
)
