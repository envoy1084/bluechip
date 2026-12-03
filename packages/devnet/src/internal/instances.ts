import * as Effect from "effect/Effect"
import { Instance, Pool } from "prool"
import { BUNDLER_KEYS } from "../Accounts.ts"
import { DevnetError } from "../DevnetError.ts"
import { BASE_FEE_WEI } from "../Fees.ts"

/**
 * Base's latest hardfork, which runs the B20 stock tokens' precompiles.
 *
 * @internal
 */
export const HARDFORK = "base:Denim"

/**
 * Anvil from the captured state: Base's hardfork, chain id 8453 so signatures match Base's, and Base's fees (about
 * 0.01 gwei), so gas budgets behave as they do on Base.
 *
 * @internal
 */
export const anvil = (state: string): Instance.Instance =>
  Instance.anvil({
    hardfork: HARDFORK as never,
    chainId: 8453,
    loadState: state,
    blockBaseFeePerGas: BASE_FEE_WEI
  })

/**
 * Alto on EntryPoint v0.7 against the Anvil at `rpcUrl`, tracing every operation's validation against ERC-7562 as
 * the shared mempool does (safe mode), and bundling as soon as an operation arrives. On a fork, `maxBlockRange` keeps
 * its receipts' log reads to the fork's own blocks, off the remote node.
 *
 * @internal
 */
export const alto = (
  rpcUrl: string,
  options: { readonly maxBlockRange?: number | undefined } = {}
): Instance.Instance =>
  Instance.alto({
    entrypoints: ["0x0000000071727De22E5E9d8BAf0edAc6f37da032"],
    rpcUrl,
    executorPrivateKeys: [BUNDLER_KEYS.executor],
    utilityPrivateKey: BUNDLER_KEYS.utility,
    safeMode: true,
    bundleMode: "auto",
    maxBundleWait: 50,
    pollingInterval: 50,
    ...(options.maxBlockRange === undefined ? {} : { maxBlockRange: options.maxBlockRange })
  })

/**
 * Starts `instance` for the scope on a free port (prool's pool picks it), and stops it when the scope closes; Alto
 * with its clock `altoClockSeconds` off the real one (`withAltoClock`).
 *
 * @internal
 */
export const start = (name: string, instance: Instance.Instance, altoClockSeconds = 0) =>
  Effect.acquireRelease(
    Effect.tryPromise({
      try: async () => {
        const pool = Pool.define({ instance, limit: 1 })
        return { pool, started: await withAltoClock(altoClockSeconds, () => pool.start(1)) }
      },
      catch: (cause) => new DevnetError({ operation: `starting ${name}`, cause })
    }),
    ({ pool }) => Effect.promise(() => pool.destroyAll())
  ).pipe(Effect.map(({ started }) => started))

/**
 * Starts `instance` for the scope on its own fixed port, and stops it when the scope closes.
 *
 * @internal
 */
export const startOnPort = (name: string, instance: Instance.Instance) =>
  Effect.acquireRelease(
    Effect.tryPromise({
      try: () => instance.start(),
      catch: (cause) => new DevnetError({ operation: `starting ${name}`, cause })
    }),
    () => Effect.promise(() => instance.stop())
  ).pipe(Effect.as(instance))

/**
 * An Anvil fork of Base at `forkBlock`, on Base's hardfork: for the capture to read from (on `port`), or, from a state
 * deployed on such a fork (`loadState`) and at Base's fees, for the fork suite.
 *
 * @internal
 */
export const forkAnvil = (
  options: {
    readonly forkUrl: string
    readonly forkBlock: bigint
    readonly port?: number | undefined
    readonly loadState?: string | undefined
  }
): Instance.Instance =>
  Instance.anvil({
    forkUrl: options.forkUrl,
    forkBlockNumber: options.forkBlock,
    hardfork: HARDFORK as never,
    chainId: 8453,
    ...(options.port === undefined ? {} : { port: options.port }),
    ...(options.loadState === undefined ? {} : { loadState: options.loadState, blockBaseFeePerGas: BASE_FEE_WEI })
  })

/**
 * Runs `start` (which starts Alto's process) with Alto's clock `seconds` off the real one: it checks an operation's
 * validAfter and validUntil against its own `Date.now`, which a preload shifts. Node reads NODE_OPTIONS when Alto's
 * process starts, so it is set only meanwhile.
 *
 * @internal
 */
export const withAltoClock = <A>(seconds: number, start: () => Promise<A>): Promise<A> => {
  const shift = encodeURIComponent(`const now = Date.now; Date.now = () => now() + ${seconds * 1000};`)
  const previous = process.env["NODE_OPTIONS"]
  process.env["NODE_OPTIONS"] = [previous, `--import=data:text/javascript,${shift}`].filter(Boolean).join(" ")
  return start().finally(() => {
    if (previous === undefined) delete process.env["NODE_OPTIONS"]
    else process.env["NODE_OPTIONS"] = previous
  })
}

/**
 * A bare Anvil on Base's hardfork, whose B20 activations `admin` may make, for the capture to build on.
 *
 * @internal
 */
export const bareAnvil = (options: { readonly admin: string; readonly port: number }): Instance.Instance =>
  Instance.anvil({
    hardfork: HARDFORK as never,
    chainId: 8453,
    baseActivationAdmin: options.admin,
    port: options.port
  } as never)
