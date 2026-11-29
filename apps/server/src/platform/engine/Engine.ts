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
import { type Role, RoleConfig, shardGroupsOf } from "../../config/Role.ts"
import { SHARD_GROUPS, SHARDS_PER_GROUP } from "./ShardGroups.ts"

/** The engine's database client, apart from the app's: for readiness checks, never for app data. */
export class EngineSql extends Context.Service<EngineSql, PgClient.PgClient>()("@bluechip/server/EngineSql") {}

/**
 * The engine's settings: its database, and where this runner listens and how other runners reach it
 * (`RUNNER_HOST`: the container's address on Swarm, `localhost` alone).
 */
export const EngineConfig = Config.all({
  databaseUrl: Config.Redacted("ENGINE_DATABASE_URL"),
  host: Config.String("RUNNER_HOST").pipe(Config.withDefault("localhost")),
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
    // advisory lock in one `SELECT`, and Postgres caps a select list at 1,664 entries, under one group's 2,048 shards.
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
