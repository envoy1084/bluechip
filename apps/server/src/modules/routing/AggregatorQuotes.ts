// The aggregators' routes, from their APIs: KyberSwap's (`/routes`, then `/route/build` for the account) and 0x's
// (`/swap/allowance-holder/quote`, with `ZEROEX_API_KEY`). Each answers what the route returns and the calldata that
// makes it, built for the account and the tolerance; the planner checks the calldata the way their venue adapters will, and
// bounds how long it waits. Only on Base: paper money's network has neither.
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { tokenOf } from "@bluechip/chain/market/Calls"
import { fromRaw, toRaw } from "@bluechip/chain/Units"
import type { Asset } from "@bluechip/domain/policies/Rebalance"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Schema from "effect/Schema"
import type { Hex } from "viem"

/** An aggregator a route can go through. */
export type Aggregator = "kyber" | "zeroEx"

/** A route an aggregator offers: what it returns (in the app's units), and the calldata to send. */
export interface AggregatorRoute {
  readonly quotedOut: bigint
  readonly data: Hex
}

/** The aggregator didn't answer with a route. */
export class AggregatorFailed extends Data.TaggedError("AggregatorFailed")<{
  readonly aggregator: Aggregator
  readonly cause: unknown
}> {}

/** What a route is asked for. */
export interface AggregatorRequest {
  readonly aggregator: Aggregator
  readonly tokenIn: Asset
  readonly tokenOut: Asset
  readonly amountIn: bigint
  /** Who sends it and gets the output. */
  readonly account: Hex
  readonly toleranceBps: number
}

/** The aggregators' APIs. */
export class AggregatorQuotes extends Context.Service<AggregatorQuotes, {
  /** The aggregators this network has, in the order they are asked. */
  readonly available: ReadonlyArray<Aggregator>
  readonly route: (request: AggregatorRequest) => Effect.Effect<AggregatorRoute, AggregatorFailed>
}>()("@bluechip/server/AggregatorQuotes") {
  static readonly layer = Layer.effect(
    AggregatorQuotes,
    Effect.gen(function*() {
      const deployment = yield* ChainDeployment
      const http = (yield* HttpClient.HttpClient).pipe(HttpClient.filterStatusOk)
      const zeroExKey = yield* Config.option(Config.Redacted("ZEROEX_API_KEY"))
      // Off, the planner quotes the exchange's pools alone (tests, or an aggregator misbehaving).
      const enabled = yield* Config.Boolean("AGGREGATORS_ENABLED").pipe(Config.withDefault(true))
      const onBase = enabled && (deployment.network === "base" || deployment.network === "local")

      const available: Array<Aggregator> = []
      if (onBase && deployment.aggregators.kyber !== null) available.push("kyber")
      if (onBase && deployment.aggregators.zeroEx !== null && Option.isSome(zeroExKey)) available.push("zeroEx")

      const kyber = Effect.fnUntraced(function*(request: AggregatorRequest) {
        const base = "https://aggregator-api.kyberswap.com/base/api/v1"
        const routes = yield* http.execute(
          HttpClientRequest.get(`${base}/routes`).pipe(
            HttpClientRequest.setUrlParams({
              tokenIn: tokenOf(deployment, request.tokenIn),
              tokenOut: tokenOf(deployment, request.tokenOut),
              amountIn: String(request.amountIn)
            }),
            HttpClientRequest.setHeader("x-client-id", "bluechip")
          )
        ).pipe(
          Effect.flatMap(HttpClientResponse.schemaBodyJson(Schema.Struct({
            data: Schema.Struct({ routeSummary: Schema.Record(Schema.String, Schema.Unknown) })
          })))
        )
        const built = yield* http.execute(
          HttpClientRequest.post(`${base}/route/build`).pipe(
            HttpClientRequest.setHeader("x-client-id", "bluechip"),
            HttpClientRequest.bodyJsonUnsafe({
              routeSummary: routes.data.routeSummary,
              sender: request.account,
              recipient: request.account,
              slippageTolerance: request.toleranceBps
            })
          )
        ).pipe(
          Effect.flatMap(HttpClientResponse.schemaBodyJson(Schema.Struct({
            data: Schema.Struct({ amountOut: Schema.String, data: Schema.String })
          })))
        )
        return { quotedOut: BigInt(built.data.amountOut), data: built.data.data as Hex }
      })

      const zeroEx = Effect.fnUntraced(function*(request: AggregatorRequest) {
        const key = Option.getOrThrow(zeroExKey)
        const quote = yield* http.execute(
          HttpClientRequest.get("https://api.0x.org/swap/allowance-holder/quote").pipe(
            HttpClientRequest.setUrlParams({
              chainId: String(deployment.chainId),
              sellToken: tokenOf(deployment, request.tokenIn),
              buyToken: tokenOf(deployment, request.tokenOut),
              sellAmount: String(request.amountIn),
              taker: request.account,
              slippageBps: String(request.toleranceBps)
            }),
            HttpClientRequest.setHeaders({ "0x-api-key": Redacted.value(key), "0x-version": "v2" })
          )
        ).pipe(
          Effect.flatMap(HttpClientResponse.schemaBodyJson(Schema.Struct({
            buyAmount: Schema.String,
            transaction: Schema.Struct({ data: Schema.String })
          })))
        )
        return { quotedOut: BigInt(quote.buyAmount), data: quote.transaction.data as Hex }
      })

      // The APIs speak the chain's units: the input scaled down to them, what comes out back to the app's, rounded down.
      const route = Effect.fn("AggregatorQuotes.route")(function*(request: AggregatorRequest) {
        const raw = { ...request, amountIn: toRaw(deployment, request.tokenIn, request.amountIn, "down") }
        const offered = yield* (request.aggregator === "kyber" ? kyber(raw) : zeroEx(raw)).pipe(
          Effect.mapError((cause) => new AggregatorFailed({ aggregator: request.aggregator, cause }))
        )
        return { ...offered, quotedOut: fromRaw(deployment, request.tokenOut, offered.quotedOut, "down") }
      })

      return AggregatorQuotes.of({ available, route })
    })
  )
}
