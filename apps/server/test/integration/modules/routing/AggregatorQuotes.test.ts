import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { assert, describe, layer } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import kyberBuy from "../../../../../../contracts/test/fixtures/calldata/kyber-buy-aapl.json" with { type: "json" }
import zeroExBuy from "../../../../../../contracts/test/fixtures/calldata/zerox-buy-aapl.json" with { type: "json" }
import { AggregatorQuotes } from "../../../../src/modules/routing/AggregatorQuotes.ts"
import { TestHttp } from "../../../utils/TestHttp.ts"

const account = "0x000000000000000000000000000000000000dEaD"

// Base, with a 0x key: the APIs answer with the routes recorded from them (`contracts/test/fixtures/calldata/`).
layer(
  AggregatorQuotes.layer.pipe(
    Layer.provideMerge(TestHttp.layer),
    Layer.provide(ChainDeployment.layerFor("base")),
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ ZEROEX_API_KEY: "test-key" })))
  )
)("AggregatorQuotes on Base", (it) => {
  describe("route", () => {
    it.effect("Kyber: its route built for the account, with what it returns", () =>
      Effect.gen(function*() {
        const http = yield* TestHttp
        yield* http.answer("GET /base/api/v1/routes", 200, { data: { routeSummary: { amountOut: "27810000" } } })
        yield* http.answer("POST /base/api/v1/route/build", 200, {
          data: { amountOut: "27810000", data: kyberBuy.data }
        })

        const route = yield* (yield* AggregatorQuotes).route({
          aggregator: "kyber",
          tokenIn: "USDC",
          tokenOut: "AAPL",
          amountIn: 100_000_000n,
          account,
          toleranceBps: 50
        })
        const [routes, build] = yield* http.requests

        assert.deepStrictEqual(route, { quotedOut: 27_810_000n, data: kyberBuy.data })
        assert.deepStrictEqual(Object.fromEntries(routes!.url.searchParams), {
          tokenIn: kyberBuy.tokenIn,
          tokenOut: kyberBuy.tokenOut,
          amountIn: "100000000"
        })
        assert.deepStrictEqual(build!.body, {
          routeSummary: { amountOut: "27810000" },
          sender: account,
          recipient: account,
          slippageTolerance: 50
        })
      }))

    it.effect("0x: its AllowanceHolder quote, with the key", () =>
      Effect.gen(function*() {
        const http = yield* TestHttp
        yield* http.answer("GET /swap/allowance-holder/quote", 200, {
          buyAmount: zeroExBuy.amountOut,
          transaction: { data: zeroExBuy.data }
        })

        const route = yield* (yield* AggregatorQuotes).route({
          aggregator: "zeroEx",
          tokenIn: "USDC",
          tokenOut: "AAPL",
          amountIn: 100_000_000n,
          account,
          toleranceBps: 50
        })

        assert.deepStrictEqual(route, { quotedOut: 27_810_699n, data: zeroExBuy.data })
      }))

    it.effect("Kyber answering 500: failed, naming Kyber", () =>
      Effect.gen(function*() {
        const http = yield* TestHttp
        yield* http.answer("GET /base/api/v1/routes", 500, { message: "internal error" })

        const failed = yield* (yield* AggregatorQuotes).route({
          aggregator: "kyber",
          tokenIn: "USDC",
          tokenOut: "AAPL",
          amountIn: 100_000_000n,
          account,
          toleranceBps: 50
        }).pipe(Effect.flip)

        assert.deepStrictEqual([failed._tag, failed.aggregator], ["AggregatorFailed", "kyber"])
      }))
  })

  describe("available", () => {
    it.effect("Base with a 0x key: Kyber, then 0x", () =>
      Effect.gen(function*() {
        assert.deepStrictEqual((yield* AggregatorQuotes).available, ["kyber", "zeroEx"])
      }))
  })
})

layer(
  AggregatorQuotes.layer.pipe(
    Layer.provide(TestHttp.layer),
    Layer.provide(ChainDeployment.layerFor("base")),
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({})))
  )
)("AggregatorQuotes on Base without a 0x key", (it) => {
  it.effect("available: Kyber only", () =>
    Effect.gen(function*() {
      assert.deepStrictEqual((yield* AggregatorQuotes).available, ["kyber"])
    }))
})

layer(
  AggregatorQuotes.layer.pipe(
    Layer.provide(TestHttp.layer),
    Layer.provide(ChainDeployment.layerFor("sepolia")),
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ ZEROEX_API_KEY: "test-key" })))
  )
)("AggregatorQuotes on paper money", (it) => {
  it.effect("available: none, Base Sepolia has neither", () =>
    Effect.gen(function*() {
      assert.deepStrictEqual((yield* AggregatorQuotes).available, [])
    }))
})
