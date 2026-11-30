/**
 * The devnet in a test file: this worker's `Devnet`, with the chain client, its deployment, `DevChain` and
 * `TestAgents` on it. The project's Vitest `globalSetup` must serve the devnet (`globalSetup.ts`).
 *
 * @since 0.0.0
 */
import * as Layer from "effect/Layer"
import { Server } from "prool/vitest"
import { inject } from "vitest"
import { contextKey, Devnet, type DevnetContext, stateKey } from "./Devnet.ts"
import { TestAgents } from "./TestAgents.ts"

declare module "vitest" {
  interface ProvidedContext {
    readonly [contextKey]: DevnetContext
    readonly [stateKey]: string
  }
}

const withChain = <A, E, R>(devnet: Layer.Layer<Devnet | A, E, R>) => {
  // Fresh: the chain layer is memoized, and a shared one would talk to another devnet's chain.
  const chain = Layer.provideMerge(Layer.fresh(Devnet.layerChain), devnet)
  return Layer.provideMerge(TestAgents.layer, chain)
}

/**
 * This worker's devnet with `ChainClient`, `ChainDeployment`, `DevChain` and `TestAgents`, for `layer(...)` in a
 * test file. Experimental, as `TestAgents` is.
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
