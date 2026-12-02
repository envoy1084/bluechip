// The route planner: every way a trade can go that its venues allow, quoted and costed, then the one that brings the
// most after gas (`choose`, the domain's pure decision). Candidates are the exchange's single pool and paths through
// USDC, WETH and cbBTC (one `multicall` a hop), splits in tenths of the two best of those, and the aggregators
// (800 ms each, behind a circuit breaker, so a slow or failing API drops out instead of slowing the trade). Gas is
// each shape's measured execution gas at the block's price plus the L1 fee of its calldata, in the output token.
import { aggregatorAbi } from "@bluechip/chain/Abis"
import { ChainClient } from "@bluechip/chain/ChainClient"
import type { ChainError } from "@bluechip/chain/ChainError"
import { checkKyberRoute, checkZeroExQuote } from "@bluechip/chain/market/Aggregators"
import { routeCalls, tokenOf } from "@bluechip/chain/market/Calls"
import { poolRoutes, shapeOf } from "@bluechip/chain/market/Candidates"
import { SHAPE_GAS } from "@bluechip/chain/market/Gas"
import { gasPriceOracleAbi } from "@bluechip/chain/market/L1Fee"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { sharesFor, Usdc } from "@bluechip/domain/market/Units"
import type { Asset } from "@bluechip/domain/policies/Rebalance"
import type { Venue } from "@bluechip/domain/policies/Venues"
import {
  Candidate,
  choose,
  DEFAULT_TOLERANCE_BPS,
  isSinglePool,
  minOutOf,
  netOf,
  type Rejection,
  Route,
  RouteLeg,
  RoutePlan,
  type RouteVenue
} from "@bluechip/domain/trading/Route"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as CircuitBreaker from "effect/persistence/CircuitBreaker"
import * as Result from "effect/Result"
import { concat, type Hex } from "viem"
import {
  AggregatorsDuration,
  count,
  record,
  RoutesCandidates,
  RoutesEdge,
  RoutesPlanned,
  venueOf
} from "../../platform/telemetry/Metrics.ts"
import { ReferencePrices } from "../market/ReferencePrices.ts"
import { type Aggregator, AggregatorQuotes } from "./AggregatorQuotes.ts"
import { PoolQuotes } from "./PoolQuotes.ts"

// How long an aggregator may take to answer before it drops out of the comparison.
const AGGREGATOR_BUDGET = "800 millis"

// The swap's own deadline, counted from the chain's latest block (the swap checks `block.timestamp`).
const DEADLINE_SECONDS = 180

// Base's usual tip on top of the base fee: 0.001 gwei.
const TIP = BigInt(1_000_000)

// Splits are tried in tenths of the trade.
const TENTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9]

/** What a trade is planned for. */
export interface PlanRequest {
  readonly tokenIn: Asset
  readonly tokenOut: Asset
  readonly amountIn: bigint
  /** Who sends it and gets the output. */
  readonly account: Hex
  /** The venues the agent (or your account) may trade through. */
  readonly venues: ReadonlyArray<Venue>
  /** The agent's fair-price collar: `minOut` is never looser. */
  readonly collarBps: number
  /** `false` plans only one-call routes: a wave whose splits would pass `TradeGuard`'s calls an operation. */
  readonly split?: boolean
}

/** The plan, and each of its route's legs' built calldata (an aggregator's; `null` for the exchange's pools). */
export interface PlannedRoute {
  readonly plan: RoutePlan
  readonly built: ReadonlyArray<Hex | null>
}

/** No venue could quote the trade. */
export class NoRoute extends Data.TaggedError("NoRoute")<{ readonly reason: string }> {}

interface Quoted {
  readonly legs: ReadonlyArray<RouteLeg>
  readonly quotedOut: bigint
  readonly rejected: Rejection | null
  readonly built: ReadonlyArray<Hex | null>
}

/** Plans trades' routes. */
export class RoutePlanner extends Context.Service<RoutePlanner, {
  readonly plan: (request: PlanRequest) => Effect.Effect<PlannedRoute, NoRoute | ChainError>
}>()("@bluechip/server/RoutePlanner") {
  static readonly layer = Layer.effect(
    RoutePlanner,
    Effect.gen(function*() {
      const chain = yield* ChainClient
      const pools = yield* PoolQuotes
      const aggregators = yield* AggregatorQuotes
      const references = yield* ReferencePrices
      const breaker = yield* CircuitBreaker.make({
        tripPolicy: CircuitBreaker.consecutive(5),
        openDuration: "30 seconds"
      })
        .pipe(Effect.provide(CircuitBreaker.layerStoreMemory()))
      const { deployment } = chain

      const leg = (
        venue: RouteVenue,
        path: ReadonlyArray<Asset | "WETH" | "cbBTC">,
        amountIn: bigint,
        quotedOut: bigint
      ) => new RouteLeg({ venue, path: [...path], amountIn, quotedOut })

      // The exchange's routes at the whole amount, then splits of the two best.
      const poolCandidates = Effect.fnUntraced(function*(request: PlanRequest) {
        const routes = poolRoutes(deployment, request.tokenIn, request.tokenOut, request.venues)
        if (routes.length === 0) return []
        const whole = yield* pools.quote(routes.map((route) => ({ path: route.path, amountIn: request.amountIn })))
        const quoted: Array<Quoted> = routes.map((route, index) => {
          const out = whole.amountsOut[index] ?? null
          return {
            legs: [leg(route.venue, route.path, request.amountIn, out ?? BigInt(0))],
            quotedOut: out ?? BigInt(0),
            rejected: out === null ? "quoteFailed" : null,
            built: [null]
          }
        })

        const [first, second] = [...routes.keys()].filter((index) => quoted[index]!.rejected === null)
          .sort((a, b) => quoted[b]!.quotedOut > quoted[a]!.quotedOut ? 1 : -1)
        if (request.split === false || first === undefined || second === undefined) return quoted

        const shares = TENTHS.map((tenths) => request.amountIn * BigInt(tenths) / BigInt(10))
        const split = yield* pools.quote(shares.flatMap((amount) => [
          { path: routes[first]!.path, amountIn: amount },
          { path: routes[second]!.path, amountIn: request.amountIn - amount }
        ]))
        for (const [position, amount] of shares.entries()) {
          const a = split.amountsOut[position * 2] ?? null
          const b = split.amountsOut[position * 2 + 1] ?? null
          if (a === null || b === null) continue
          quoted.push({
            legs: [
              leg(routes[first]!.venue, routes[first]!.path, amount, a),
              leg(routes[second]!.venue, routes[second]!.path, request.amountIn - amount, b)
            ],
            quotedOut: a + b,
            rejected: null,
            built: [null, null]
          })
        }
        return quoted
      })

      const aggregatorCandidate = Effect.fnUntraced(function*(aggregator: Aggregator, request: PlanRequest) {
        const toleranceBps = Math.min(DEFAULT_TOLERANCE_BPS, request.collarBps)
        const [took, asked] = yield* aggregators.route({ ...request, aggregator, toleranceBps }).pipe(
          breaker.execute({ key: aggregator }),
          Effect.timeoutOrElse({ duration: AGGREGATOR_BUDGET, orElse: () => Effect.succeed("timedOut" as const) }),
          Effect.orElseSucceed(() => "quoteFailed" as const),
          Effect.timed
        )
        yield* record(AggregatorsDuration, Duration.toMillis(took), {
          aggregator,
          outcome: asked === "timedOut" ? "timed_out" : asked === "quoteFailed" ? "failed" : "ok"
        })
        const path = [request.tokenIn, request.tokenOut]
        if (typeof asked === "string") {
          return {
            legs: [leg(aggregator, path, request.amountIn, BigInt(0))],
            quotedOut: BigInt(0),
            rejected: asked,
            built: [null]
          }
        }

        const expected = {
          tokenIn: tokenOf(deployment, request.tokenIn),
          tokenOut: tokenOf(deployment, request.tokenOut),
          amountIn: request.amountIn,
          account: request.account
        }
        const checked = aggregator === "kyber"
          ? checkKyberRoute(asked.data, expected)
          : checkZeroExQuote(deployment, asked.data, expected)
        return {
          legs: [leg(aggregator, path, request.amountIn, asked.quotedOut)],
          quotedOut: asked.quotedOut,
          rejected: Result.isFailure(checked) ? checked.failure : null,
          built: [asked.data]
        } satisfies Quoted
      })

      const plan = Effect.fn("RoutePlanner.plan")(function*(request: PlanRequest) {
        yield* Effect.annotateCurrentSpan({ "trade.side": request.tokenIn === "USDC" ? "buy" : "sell" })
        const asked = aggregators.available.filter((aggregator) => request.venues.includes(aggregator))
        const [fromPools, fromAggregators, block, ethFeed] = yield* Effect.all([
          poolCandidates(request),
          Effect.forEach(asked, (aggregator) => aggregatorCandidate(aggregator, request), { concurrency: "unbounded" }),
          chain.use("read the latest block", (client) => client.getBlock()),
          chain.use("read ETH's price", (client) =>
            client.readContract({
              address: deployment.hopTokens.weth.feed,
              abi: aggregatorAbi,
              functionName: "latestRoundData"
            }))
        ], { concurrency: "unbounded" })
        const quoted = [...fromPools, ...fromAggregators]
        const deadline = DateTime.makeUnsafe((Number(block.timestamp) + DEADLINE_SECONDS) * 1000)

        // Each candidate's calls, for its L1 fee, and its execution gas by shape.
        const routeOf = (candidate: Quoted) =>
          new Route({
            tokenIn: request.tokenIn,
            tokenOut: request.tokenOut,
            amountIn: request.amountIn,
            legs: candidate.legs,
            quotedOut: candidate.quotedOut,
            minOut: candidate.quotedOut,
            deadline
          })
        const live = quoted.filter((candidate) => candidate.rejected === null)
        const l1Fees = live.length === 0 ? [] : yield* chain.use("read the L1 fees", (client) =>
          client.multicall({
            allowFailure: true,
            contracts: live.map((candidate) => ({
              address: deployment.gas.gasPriceOracle,
              abi: gasPriceOracleAbi,
              functionName: "getL1Fee" as const,
              args: [
                concat(
                  routeCalls(deployment, routeOf(candidate), { recipient: request.account, built: candidate.built })
                    .map((call) => call.data)
                )
              ] as const
            }))
          }))

        const gasPrice = (block.baseFeePerGas ?? BigInt(0)) + TIP
        const ethUsd = ethFeed[1] > BigInt(0) ? ethFeed[1] : BigInt(0)
        const stockPrice = request.tokenOut === "USDC"
          ? undefined
          : (yield* references.all.pipe(Effect.orElseSucceed(() => new Map()))).get(request.tokenOut as StockSymbol)
        const inOutput = (wei: bigint) => {
          // wei × $/ETH (8 decimals) to USDC's 6 decimals.
          const usdc = Usdc.make(wei * ethUsd / BigInt(10) ** BigInt(20))
          if (request.tokenOut === "USDC") return usdc
          return stockPrice === undefined ? BigInt(0) : sharesFor(usdc, stockPrice.price)
        }

        const candidates = quoted.map((candidate) => {
          const position = live.indexOf(candidate)
          const l1 = position === -1 ? undefined : l1Fees[position]
          const execution = candidate.legs.reduce((total, routeLeg) => total + SHAPE_GAS[shapeOf(routeLeg)], BigInt(0))
          const wei = execution * gasPrice + (l1?.status === "success" ? l1.result : BigInt(0))
          return new Candidate({
            legs: candidate.legs,
            quotedOut: candidate.quotedOut,
            gasCost: candidate.rejected === null ? inOutput(wei) : BigInt(0),
            rejected: candidate.rejected
          })
        })

        const chosen = choose(candidates)
        for (const candidate of candidates) {
          yield* count(RoutesCandidates, { venue: venueOf(candidate), outcome: candidate.rejected ?? "quoted" })
        }
        if (Result.isFailure(chosen)) {
          yield* count(RoutesPlanned, { choice: "noRoute", venue: "none" })
          return yield* new NoRoute({ reason: chosen.failure })
        }
        const best = candidates[chosen.success.index]!
        yield* count(RoutesPlanned, { choice: chosen.success.choice, venue: venueOf(best) })
        // How much more than the single pool the chosen route brings after gas, when the single pool quoted.
        const single = candidates.find((candidate) => candidate.rejected === null && isSinglePool(candidate))
        if (single !== undefined && netOf(single) > BigInt(0)) {
          const edge = Number((netOf(best) - netOf(single)) * BigInt(10_000) / netOf(single))
          yield* record(RoutesEdge, Math.max(0, edge), { venue: venueOf(best) })
        }
        const winner = quoted[chosen.success.index]!
        const route = new Route({
          ...routeOf(winner),
          minOut: minOutOf(winner.quotedOut, { collarBps: request.collarBps })
        })
        return {
          plan: new RoutePlan({ route, candidates, chosen: chosen.success.index, choice: chosen.success.choice }),
          built: winner.built
        }
      })

      return RoutePlanner.of({ plan })
    })
  )
}
