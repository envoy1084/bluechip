/**
 * The devnet in a test file: this worker's `Devnet`, with the chain client, its deployment, `DevChain`, `TestAccounts`
 * and `TestAgents` on it. The project's Vitest `globalSetup` must serve the devnet (`globalSetup.ts`); a fork of Base
 * needs none (`layerFork`).
 *
 * @since 0.0.0
 */
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { Server } from "prool/vitest"
import { inject } from "vitest"
import { contextKey, Devnet, type DevnetContext, FORK_BLOCK, stateKey } from "./Devnet.ts"
import { TestAccounts } from "./TestAccounts.ts"
import { TestAgents } from "./TestAgents.ts"

declare module "vitest" {
  interface ProvidedContext {
    readonly [contextKey]: DevnetContext
    readonly [stateKey]: string
  }
}

const withAgents = <A, E, R>(chain: Layer.Layer<A, E, R>) =>
  Layer.provideMerge(TestAgents.layer, Layer.provideMerge(TestAccounts.layer, chain))

// Fresh: the chain layer is memoized, and a shared one would talk to another devnet's chain.
const withChain = <A, E, R>(devnet: Layer.Layer<Devnet | A, E, R>) =>
  withAgents(Layer.provideMerge(Layer.fresh(Devnet.layerChain), devnet))

/**
 * This worker's devnet with `ChainClient`, `ChainDeployment`, `DevChain`, `TestAccounts` and `TestAgents`, for
 * `layer(...)` in a test file. Experimental, as `TestAgents` is.
 *
 * @stability experimental
 * @category layers
 * @since 0.0.0
 */
export const layer = withChain(Devnet.layer(inject(contextKey)))

/**
 * A devnet of the file's own (`Devnet.layerIsolated`) with the same services and `DevnetClock`, for tests that move the
 * chain's clock, which must never move on the worker's shared chain. Experimental, as `TestAgents` is.
 *
 * @stability experimental
 * @category layers
 * @since 0.0.0
 */
export const layerIsolated = withChain(Devnet.layerIsolated(inject(stateKey)))

/**
 * A fork of Base of the file's own (`Devnet.layerFork`) at `FORK_BLOCK`, on Base's deployment (`Devnet.layerChainBase`),
 * with `TestAccounts`, `TestAgents` and `DevnetClock`. It forks through `BASE_FORK_RPC_URL` from the state in
 * `BLUECHIP_FORK_STATE`, which `node scripts/bin.ts devnet fork` (`pnpm test:fork`) writes and sets. Experimental, as
 * `TestAgents` is.
 *
 * @stability experimental
 * @category layers
 * @since 0.0.0
 */
export const layerFork = withAgents(Layer.provideMerge(
  Devnet.layerChainBase,
  Layer.unwrap(
    Config.all({ forkUrl: Config.String("BASE_FORK_RPC_URL"), state: Config.String("BLUECHIP_FORK_STATE") }).pipe(
      Effect.map(({ forkUrl, state }) => Devnet.layerFork({ forkUrl, forkBlock: FORK_BLOCK, state })),
      Effect.orDie
    )
  )
))

/**
 * This worker's Anvil and Alto URLs, for code that reads them from config (such as `BUNDLER_URL`).
 *
 * @stability unstable
 * @category getters
 * @since 0.0.0
 */
export const urls = (): { readonly rpcUrl: string; readonly bundlerUrl: string } => {
  const servers = Server.get(inject(contextKey))
  return { rpcUrl: servers.anvil.url, bundlerUrl: servers.alto.url }
}
