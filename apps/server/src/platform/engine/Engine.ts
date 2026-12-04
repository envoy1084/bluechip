// bluechip's durable engine: Effect's cluster on networked runners (the socket transport), keeping entity mailboxes,
// workflow state, singletons and crons in the engine's own database (`ENGINE_DATABASE_URL`: `cluster_*` tables,
// created by Effect's own migrations). A runner hosts the shard groups of its role; `api` is a client only, sending to
// entities it never hosts. The engine connects to Postgres directly, apart from the app's pool.
import * as NodeClusterSocket from "@effect/platform-node/NodeClusterSocket"
import * as NodeCrypto from "@effect/platform-node/NodeCrypto"
import * as PgClient from "@effect/sql-pg/PgClient"
import * as ClusterWorkflowEngine from "effect/cluster/ClusterWorkflowEngine"
import * as RunnerAddress from "effect/cluster/RunnerAddress"
import * as ShardingConfig from "effect/cluster/ShardingConfig"
import * as SqlMessageStorage from "effect/cluster/SqlMessageStorage"
import * as SqlRunnerStorage from "effect/cluster/SqlRunnerStorage"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as os from "node:os"
import { type Role, RoleConfig, shardGroupsOf } from "../../config/Role.ts"
import { SHARD_GROUPS, SHARDS_PER_GROUP } from "./ShardGroups.ts"

/** The engine's database client, apart from the app's: for readiness checks, never for app data. */
export class EngineSql extends Context.Service<EngineSql, PgClient.PgClient>()("@bluechip/server/EngineSql") {}

/** What the engine has yet to do, read from its own tables (whatever their prefix), for the gauges. */
export class EngineMessages extends Context.Service<EngineMessages, {
  /** Messages saved and not yet processed, by entity type (workflows and the durable clock among them). */
  readonly unprocessed: Effect.Effect<ReadonlyMap<string, number>>
}>()("@bluechip/server/EngineMessages") {
  static readonly layer = (prefix: string) =>
    Layer.effect(
      EngineMessages,
      Effect.gen(function*() {
        const sql = yield* EngineSql
        const messages = sql(`${prefix}_messages`)

        const unprocessed = sql<{ readonly entity_type: string; readonly n: number }>`
          select entity_type, count(*)::int as n from ${messages} where not processed group by entity_type
        `.pipe(
          Effect.map((rows) => new Map(rows.map((row) => [row.entity_type, row.n]))),
          Effect.orDie
        )

        return EngineMessages.of({ unprocessed })
      })
    )
}

/**
 * The address other runners reach this one at: the first IPv4 address of `interfaces` (as `os.networkInterfaces`
 * lists them) off the loopback, else `localhost`.
 */
export const ownAddress = (interfaces: NodeJS.Dict<ReadonlyArray<os.NetworkInterfaceInfo>>): string => {
  for (const addresses of Object.values(interfaces)) {
    const found = addresses?.find((address) => address.family === "IPv4" && !address.internal)
    if (found !== undefined) return found.address
  }
  return "localhost"
}

/**
 * The engine's settings: its database, and where this runner listens and how other runners reach it. `RUNNER_HOST`
 * when set; else, in production, the container's own address, so each copy registers itself (a service's name is
 * shared by its copies, and on a shared network by another deployment's); `localhost` otherwise, a process alone.
 */
export const EngineConfig = Config.all({
  databaseUrl: Config.Redacted("ENGINE_DATABASE_URL"),
  host: Config.all({
    host: Config.option(Config.String("RUNNER_HOST")),
    env: Config.String("NODE_ENV").pipe(Config.withDefault("development"))
  }).pipe(
    Config.map(({ env, host }) =>
      Option.getOrElse(host, () => env === "production" ? ownAddress(os.networkInterfaces()) : "localhost")
    )
  ),
  port: Config.Port("RUNNER_PORT").pipe(Config.withDefault(34431))
})

/**
 * The engine for `role`, on the engine database at `databaseUrl`, this runner at `host:port` (listening on every
 * interface). Shard locks refresh every 10 s and expire after 35 s (Effect's defaults): a runner that dies without
 * releasing its shards loses them within a minute, and one stopped gracefully releases them first
 * (`preemptiveShutdown`), so its entities move at once.
 */
export const engineLayer = (options: {
  readonly role: Role
  readonly databaseUrl: Redacted.Redacted
  readonly host: string
  readonly port: number
  readonly shardsPerGroup?: number | undefined
  /** The engine tables' prefix: `cluster` in every deployment; a test's own, so its runners share nothing else. */
  readonly tablePrefix?: string | undefined
}) => {
  const shardingConfig: Partial<ShardingConfig.ShardingConfig["Service"]> = {
    runnerAddress: Option.some(RunnerAddress.make(options.host, options.port)),
    runnerListenAddress: Option.some(RunnerAddress.make("0.0.0.0", options.port)),
    shardsPerGroup: options.shardsPerGroup ?? SHARDS_PER_GROUP,
    availableShardGroups: SHARD_GROUPS,
    assignedShardGroups: shardGroupsOf(options.role),
    preemptiveShutdown: true,
    // Shard locks are rows in the locks table, expiring after 35 s, not advisory locks: Effect takes every shard's
    // advisory lock in one `SELECT`, which Postgres caps at 1,664 entries; rows leave `SHARDS_PER_GROUP` free to grow.
    shardLockDisableAdvisory: true,
    // A message sent before this runner holds its shards (just after a start) waits for the next poll: keep that
    // to a second rather than Effect's default 10, since a trade may be waiting behind it.
    entityMessagePollInterval: "1 second",
    refreshAssignmentsInterval: "1 second"
  }
  const prefix = options.tablePrefix ?? "cluster"
  const storage = Layer.merge(
    SqlMessageStorage.layerWith({ prefix }),
    Layer.orDie(SqlRunnerStorage.layerWith({ prefix }))
  ).pipe(Layer.provide([ShardingConfig.layerFromEnv(shardingConfig), NodeCrypto.layerDigest]))

  return ClusterWorkflowEngine.layer.pipe(
    Layer.provideMerge(NodeClusterSocket.layer({ clientOnly: options.role === "api", storage: "byo", shardingConfig })),
    Layer.provideMerge(storage),
    Layer.provideMerge(EngineMessages.layer(prefix)),
    Layer.provideMerge(Layer.effect(EngineSql, PgClient.PgClient)),
    Layer.provide(PgClient.layer({ url: options.databaseUrl, applicationName: `bluechip-engine-${options.role}` }))
  )
}

/** The engine for this process's `ROLE`, from `EngineConfig`. */
export const EngineLive = Layer.unwrap(Effect.gen(function*() {
  const role = yield* RoleConfig
  const config = yield* EngineConfig
  return engineLayer({ role, databaseUrl: config.databaseUrl, host: config.host, port: config.port })
}))
