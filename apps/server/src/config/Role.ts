// What one server process runs. Every role is the same image: `ROLE=all` runs every shard group in one process (the
// starting deployment), and splitting the server is a matter of deploying the roles apart, each with its own count.
import * as Config from "effect/Config"
import * as Schema from "effect/Schema"
import { SHARD_GROUPS, type ShardGroup } from "../platform/engine/ShardGroups.ts"

/** A server process's role. */
export const Role = Schema.Literals(["all", "api", "trading", "automations", "assistant", "notify", "control"])

export type Role = typeof Role.Type

/** `ROLE`, `all` unless set. */
export const RoleConfig = Config.schema(Role, "ROLE").pipe(Config.withDefault("all" as Role))

/**
 * The shard groups a role hosts: `api` none (it sends to entities from a client only), `all` every group, each worker
 * its own, and `control` the singletons.
 */
export const shardGroupsOf = (role: Role): ReadonlyArray<ShardGroup> => {
  switch (role) {
    case "all":
      return SHARD_GROUPS
    case "api":
      return []
    case "control":
      return ["singletons"]
    default:
      return [role]
  }
}
