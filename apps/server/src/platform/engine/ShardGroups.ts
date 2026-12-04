// The engine's shard groups: every entity, workflow, singleton and cron is in one, and a runner hosts the groups its
// role names (`shardGroupsOf`). Entities with no group of their own are in Effect's `default` group, which only
// `ROLE=all` hosts, so a feature can't run in a split deployment until it names its group.
import * as ClusterSchema from "effect/cluster/ClusterSchema"

/** Every shard group, Effect's `default` among them. */
export const SHARD_GROUPS = ["trading", "automations", "assistant", "notify", "singletons", "default"] as const

export type ShardGroup = typeof SHARD_GROUPS[number]

/**
 * Shards per group, fixed for life: an entity's shard is `hash(entityId) % SHARDS_PER_GROUP`, so changing it remaps
 * every entity (only with no message pending in the engine). It caps how many runners share a group, and every runner
 * rewrites a lock row per shard it holds every 10 s, so it stays no larger than the runners it will ever need.
 */
export const SHARDS_PER_GROUP = 256

/**
 * The annotation putting an entity or a workflow in `group`, for `.annotate(...inGroup("trading"))`.
 */
export const inGroup = (group: ShardGroup) => [ClusterSchema.ShardGroup, () => group] as const
