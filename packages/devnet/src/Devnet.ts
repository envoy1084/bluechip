/**
 * A local Base for tests. Every contract bluechip uses sits at its real address (EntryPoint 0.7, Kernel 3.3, Namera,
 * USDC, WETH, cbBTC, the stocks as real B20 tokens, Aerodrome Slipstream with every pool bluechip trades through,
 * Circle's paymaster, Base's L1 fee oracle, bluechip's policies), with Chainlink's feeds replaced by ones the test
 * sets and Kyber and 0x by stand-ins over the devnet's pools. Each Vitest worker has its own Anvil and Alto (see
 * `globalSetup`).
 *
 * @since 0.0.0
 */
import { ChainClient } from "@bluechip/chain/ChainClient"
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { feedOf } from "@bluechip/chain/Deployment"
import { localDeployment } from "@bluechip/chain/deployments/Base"
import { DevChain } from "@bluechip/chain/DevChain"
import type { RouteToken } from "@bluechip/domain/trading/Route"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type { Instance } from "prool"
import { Server } from "prool/vitest"
import { type Address, encodeFunctionData, type Hex, toHex } from "viem"
import {
  entryPoint07Abi,
  entryPoint07Address,
  toPackedUserOperation,
  type UserOperation
} from "viem/account-abstraction"
import { ADMIN } from "./Accounts.ts"
import { Anvil } from "./Anvil.ts"
import * as Clock from "./Clock.ts"
import { DevnetError } from "./DevnetError.ts"
import { feedsOf, setFeed, touchFeed } from "./Feeds.ts"
import { BASE_FEE_WEI } from "./Fees.ts"
import * as Instances from "./internal/instances.ts"
import { movePool, poolOf, poolsOf, setPoolDepth, sqrtPriceAt } from "./Pools.ts"
import { fund, transfer } from "./Tokens.ts"

const deployment = localDeployment

/**
 * The URLs `globalSetup` provides to test workers, under `contextKey`.
 *
 * @stability unstable
 * @category models
 * @since 0.0.0
 */
export type DevnetContext = {
  readonly anvil: { readonly url: string }
  readonly alto: { readonly url: string }
}

/**
 * The key the devnet's context is provided under; read it in a test with Vitest's `inject`.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const contextKey = "@bluechip/devnet/Devnet" as const

/**
 * The key the unpacked captured state's path is provided under, for `Devnet.layerIsolated`.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const stateKey = "@bluechip/devnet/Devnet/state" as const

/**
 * The Base block the fork suite forks at (`pnpm test:fork`): Thursday 3 December 2026, 18:49 UTC, while US markets
 * traded, so Chainlink's stock prices are live at its time. The suite's KyberSwap route was built at it
 * (`packages/chain/test-fork/fixtures/kyber-buy-amzn.json`): moving the block means recording that route again.
 *
 * @stability unstable
 * @category constants
 * @since 0.0.0
 */
export const FORK_BLOCK = BigInt(65_667_020)

/**
 * The EntryPoint's `handleOps` of signed user operations, with the admin as beneficiary: a bundler's transaction.
 *
 * @stability unstable
 * @category encoding
 * @since 0.0.0
 */
export const handleOpsCall = (operations: ReadonlyArray<UserOperation<"0.7">>): { to: Address; data: Hex } => ({
  to: entryPoint07Address,
  data: encodeFunctionData({
    abi: entryPoint07Abi,
    functionName: "handleOps",
    args: [operations.map((operation) => toPackedUserOperation(operation)), ADMIN]
  })
})

const feedFor = (token: Exclude<RouteToken, "USDC">): Address => {
  if (token === "WETH") return deployment.hopTokens.weth.feed
  if (token === "cbBTC") return deployment.hopTokens.cbBtc.feed
  const stock = deployment.stocks.find((candidate) => candidate.symbol === token)
  const feed = stock === undefined ? null : feedOf(stock)
  if (feed === null) throw new Error(`devnet: no feed for ${token}`)
  return feed
}

// Restarts Alto with its clock `seconds` off the real one.
const restartAhead = (alto: Pick<Instance.Instance, "restart">, seconds: number) =>
  Effect.tryPromise({
    try: () => Instances.withAltoClock(seconds, () => alto.restart()),
    catch: (cause) => new DevnetError({ operation: "restarting Alto ahead", cause })
  })

// `secondsAhead` is where the chain's clock is kept from the real one: 0 for the devnet, behind it for a fork, whose
// clock stays at its block's time (Base's own prices, as fresh as they were then).
const make = Effect.fnUntraced(function*(rpcUrl: string, bundlerUrl: string, fork?: { readonly secondsAhead: number }) {
  const anvil = Anvil.make(rpcUrl)
  const now = () => Math.floor(Date.now() / 1000)

  // The captured state brings back the capture's clock and base fee: agents state the latest block's time and Namera
  // bounds their operations to its UTC day, which the bundler checks against the real clock. Its prices are as old
  // as the capture, so every feed is marked as just updated. A fork's feeds are Chainlink's own: never touched.
  if (fork === undefined && (yield* anvil.latestTime) < now()) yield* anvil.setTime(now())
  yield* anvil.request("anvil_setNextBlockBaseFeePerGas", [toHex(BASE_FEE_WEI)])
  yield* anvil.mine()
  if (fork === undefined) {
    for (const feed of feedsOf(deployment)) yield* touchFeed(anvil, feed, now())
  }
  // Alto starts on its first request; let it start now, against the ready chain.
  yield* Anvil.make(bundlerUrl).request("eth_supportedEntryPoints")
  const clock = yield* Clock.keep(anvil, fork?.secondsAhead ?? 0)

  const devnet = Devnet.of({
    rpcUrl,
    bundlerUrl,
    anvil,
    setPrice: (token, price, options = {}) => setFeed(anvil, feedFor(token), price, now() - (options.ageSeconds ?? 0)),
    fund: (account, token, amount) => fund(anvil, deployment, account, token, amount),
    sendOut: (account, token, amount) =>
      transfer(anvil, deployment, { token, from: account, amount }).pipe(Effect.asVoid),
    movePool: ([token, against], price) => {
      const pool = poolOf(deployment, token, against)
      return Effect.flatMap(
        sqrtPriceAt(anvil, deployment, pool, { [token]: price }),
        (target) => movePool(anvil, deployment, pool, target)
      )
    },
    alignPools: Effect.forEach(
      poolsOf(deployment),
      (pool) =>
        Effect.flatMap(sqrtPriceAt(anvil, deployment, pool), (target) => movePool(anvil, deployment, pool, target)),
      { discard: true }
    ),
    setPoolDepth: ([a, b], usdc) => setPoolDepth(anvil, deployment, poolOf(deployment, a, b), usdc),
    simulateAt: Effect.fnUntraced(function*(seconds, calls) {
      const latest = yield* anvil.latestTime
      const [block] = (yield* anvil.request("eth_simulateV1", [{
        blockStateCalls: [{
          blockOverrides: { time: toHex(latest + seconds) },
          calls: calls.map((call) => ({ from: ADMIN, gas: toHex(10_000_000), ...call }))
        }]
      }, "latest"])) as ReadonlyArray<{ readonly calls: ReadonlyArray<{ status: Hex; returnData: Hex }> }>
      return block!.calls.map((call) => ({ success: call.status === "0x1", returnData: call.returnData }))
    })
  })
  return { devnet, clock }
})

/**
 * The current worker's devnet and the controls tests need beyond the chain's own: prices, balances of every token a
 * route can hold, pools' prices and depth. Cash and ETH also come from `DevChain`, which works on the devnet as on a
 * fork.
 *
 * @stability unstable
 * @category services
 * @since 0.0.0
 */
export class Devnet extends Context.Service<Devnet, {
  readonly rpcUrl: string
  readonly bundlerUrl: string
  readonly anvil: Anvil["Service"]
  /** Sets a token's Chainlink price (USD, 8 decimals), updated `ageSeconds` ago (0 by default). */
  readonly setPrice: (
    token: Exclude<RouteToken, "USDC">,
    price: bigint,
    options?: { readonly ageSeconds?: number }
  ) => Effect.Effect<void, DevnetError>
  /** Adds `amount` of `token` (its own units) to `account`, without a transfer. */
  readonly fund: (account: Address, token: RouteToken, amount: bigint) => Effect.Effect<void, DevnetError>
  /**
   * Sends `amount` of `token` out of `account` to the admin, as the account itself: a transfer made outside bluechip,
   * as with the account's key elsewhere. The account keeps its ETH.
   */
  readonly sendOut: (account: Address, token: RouteToken, amount: bigint) => Effect.Effect<void, DevnetError>
  /**
   * Trades against the pool of the pair until it prices the first token at `price` (USD, 8 decimals), the second at
   * its feed's price (USDC at $1).
   */
  readonly movePool: (
    pair: readonly [RouteToken, RouteToken],
    price: bigint
  ) => Effect.Effect<void, DevnetError>
  /** Moves every pool to the prices of its tokens' feeds. */
  readonly alignPools: Effect.Effect<void, DevnetError>
  /** Replaces the pool's liquidity with about `usdc` (USDC units) of its first token around its price, as much below. */
  readonly setPoolDepth: (pair: readonly [RouteToken, RouteToken], usdc: bigint) => Effect.Effect<void, DevnetError>
  /**
   * Simulates `calls` in one block `seconds` after the latest, from the admin, and returns each call's result; the
   * chain itself doesn't change. The bundler refuses an operation not valid yet by the wall clock, so a test checks
   * what the EntryPoint decides later with `handleOpsCall` here. Moving the chain's clock instead would move it for
   * every suite sharing the worker's Anvil.
   */
  readonly simulateAt: (
    seconds: number,
    calls: ReadonlyArray<{ readonly to: Address; readonly data: Hex }>
  ) => Effect.Effect<ReadonlyArray<{ readonly success: boolean; readonly returnData: Hex }>, DevnetError>
}>()("@bluechip/devnet/Devnet") {
  /**
   * Connects to the current worker's devnet: sets Base's base fee, moves its clock to now and mines a block, marks
   * every price as just updated, and keeps the chain's clock from falling behind the real one for the scope
   * (`Clock.keep`).
   *
   * @since 0.0.0
   */
  static readonly layer = (context: DevnetContext) =>
    Layer.effect(
      Devnet,
      Effect.suspend(() => {
        const servers = Server.get(context)
        return Effect.map(make(servers.anvil.url, servers.alto.url), ({ devnet }) => devnet)
      })
    )

  /**
   * A devnet of its own, for the scope: an Anvil started from the captured `state` (the unpacked file `globalSetup`
   * provides) and an Alto on it, connected as `layer` connects to the worker's. For tests that move the chain's clock:
   * on Base's hardfork Anvil never moves its clock back, so a clock moved on the worker's chain stays moved for every
   * file after.
   *
   * @since 0.0.0
   */
  static readonly layerIsolated = (state: string) =>
    Layer.effectContext(
      Effect.gen(function*() {
        const anvil = yield* Instances.start("Anvil", Instances.anvil(state))
        const alto = yield* Instances.start("Alto", Instances.alto(anvil.url))
        const { clock, devnet } = yield* make(anvil.url, alto.url)

        const moveAhead = Effect.fnUntraced(function*(seconds: number) {
          yield* clock.moveAhead(seconds)
          yield* devnet.anvil.mine()
          yield* restartAhead(alto, seconds)
        })

        return Context.make(Devnet, devnet).pipe(Context.add(DevnetClock, DevnetClock.of({ moveAhead })))
      }).pipe(Effect.orDie)
    )

  /**
   * A fork of Base of its own, for the scope: an Anvil forking Base through `forkUrl` at `forkBlock` from `state` (that
   * fork with bluechip's contracts deployed, as `node scripts/bin.ts devnet fork` writes it), and an Alto on it, both
   * with their clocks kept at the fork block's time, so Chainlink's prices stay as fresh as they were then. Everything
   * on it is Base's: never set its feeds or move its pools (`setPrice`, `movePool`, `alignPools`, `setPoolDepth`), and
   * fund only USDC, WETH and cbBTC (stocks are bought). `DevnetClock` moves it ahead of that time.
   *
   * @since 0.0.0
   */
  static readonly layerFork = (
    options: { readonly forkUrl: string; readonly forkBlock: bigint; readonly state: string }
  ) =>
    Layer.effectContext(
      Effect.gen(function*() {
        const anvil = yield* Instances.start("Anvil", Instances.forkAnvil({ ...options, loadState: options.state }))
        const behind = (yield* Anvil.make(anvil.url).latestTime) - Math.floor(Date.now() / 1000)
        const alto = yield* Instances.start("Alto", Instances.alto(anvil.url, { maxBlockRange: 200 }), behind)
        const { clock, devnet } = yield* make(anvil.url, alto.url, { secondsAhead: behind })

        const moveAhead = Effect.fnUntraced(function*(seconds: number) {
          yield* clock.moveAhead(behind + seconds)
          yield* devnet.anvil.mine()
          yield* restartAhead(alto, behind + seconds)
        })

        return Context.make(Devnet, devnet).pipe(Context.add(DevnetClock, DevnetClock.of({ moveAhead })))
      }).pipe(Effect.orDie)
    )

  /**
   * The chain client (network `local`), its deployment (`ChainDeployment`, Base's) and `DevChain`'s controls, on the
   * devnet.
   *
   * @since 0.0.0
   */
  static readonly layerChain = Layer.unwrap(
    Effect.gen(function*() {
      const devnet = yield* Devnet
      return Layer.mergeAll(
        Layer.provideMerge(DevChain.layer, Layer.succeed(ChainClient, ChainClient.make("local", devnet.rpcUrl))),
        ChainDeployment.layerFor("local")
      )
    })
  )

  /**
   * The chain client on a fork (network `base`: Base's catalog, fees to the treasury) and its deployment
   * (`ChainDeployment`). `DevChain` is the devnet's alone.
   *
   * @since 0.0.0
   */
  static readonly layerChainBase = Layer.unwrap(
    Effect.gen(function*() {
      const devnet = yield* Devnet
      return Layer.mergeAll(
        Layer.succeed(ChainClient, ChainClient.make("base", devnet.rpcUrl)),
        ChainDeployment.layerFor("base")
      )
    })
  )
}

/**
 * The clocks of a devnet of a file's own (`Devnet.layerIsolated`), which only it can move: on the worker's shared
 * devnet a moved clock would stay moved for every file after.
 *
 * @stability unstable
 * @category services
 * @since 0.0.0
 */
export class DevnetClock extends Context.Service<DevnetClock, {
  /**
   * Moves the chain and the bundler `seconds` ahead of the real clock: the chain's next block is dated then (and its
   * clock is kept that far ahead), and Alto restarts with its clock as far ahead, so an operation valid only from then
   * (a recovery 48 hours on) is taken.
   */
  readonly moveAhead: (seconds: number) => Effect.Effect<void, DevnetError>
}>()("@bluechip/devnet/DevnetClock") {}
