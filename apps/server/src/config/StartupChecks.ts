// What a process checks before it serves anything, refusing to start on a deployment whose settings contradict each
// other or the chain: the node at `BASE_RPC_URL` must be on the network's chain (a paper server on Base's node would
// sign real operations), and in production the server's database user must not be the tables' owner (the owner may
// rewrite the append-only logs). Each refusal is logged and counted (`bluechip.startup.refused`).
import { ChainClient } from "@bluechip/chain/ChainClient"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redacted from "effect/Redacted"
import { count, StartupRefused } from "../platform/telemetry/Metrics.ts"
import { AppConfig } from "./AppConfig.ts"

/**
 * Whether the server would use the tables' owner: `DATABASE_URL`'s user is `MIGRATION_DATABASE_URL`'s, or the
 * migrations have no URL of their own (so they ran as the server's user).
 */
export const runsAsOwner = (databaseUrl: string, migrationUrl: string | undefined): boolean =>
  migrationUrl === undefined ||
  decodeURIComponent(new URL(databaseUrl).username) === decodeURIComponent(new URL(migrationUrl).username)

const refuse = Effect.fnUntraced(function*(check: string, message: string) {
  yield* count(StartupRefused, { check })
  yield* Effect.logError(message)
  return yield* Effect.die(new Error(message))
})

/** The checks, run once as the process starts. */
export const StartupChecksLive = Layer.effectDiscard(Effect.gen(function*() {
  const config = yield* AppConfig
  const chain = yield* ChainClient

  if (config.env === "production") {
    const migrationUrl = yield* Config.Redacted("MIGRATION_DATABASE_URL").pipe(Config.option)
    if (
      runsAsOwner(Redacted.value(config.databaseUrl), Option.getOrUndefined(Option.map(migrationUrl, Redacted.value)))
    ) {
      return yield* refuse(
        "database_user",
        "DATABASE_URL's user is the tables' owner: set it to the server's own user, and MIGRATION_DATABASE_URL to the owner"
      )
    }
  }

  // A node that can't be reached now is the chain's outage, which the server rides out; only a wrong chain stops it.
  const chainId = yield* chain.use("getChainId", (client) => client.getChainId()).pipe(Effect.option)
  if (Option.isNone(chainId)) {
    return yield* Effect.logWarning("Couldn't read the node's chain id at start: it isn't checked")
  }
  const expected = chain.deployment.chain.id
  if (chainId.value !== expected) {
    return yield* refuse(
      "chain_id",
      `BASE_RPC_URL's node is on chain ${chainId.value}, but NETWORK=${chain.network} is chain ${expected}`
    )
  }
}))
