import { Devnet } from "@bluechip/devnet/Devnet"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { assert, describe, layer } from "@effect/vitest"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { ReferencePrices } from "../../../../src/modules/market/ReferencePrices.ts"
import { PoolQuotes } from "../../../../src/modules/routing/PoolQuotes.ts"
import { RoutePlanner } from "../../../../src/modules/routing/RoutePlanner.ts"
import { TestAggregators } from "../../../utils/TestAggregators.ts"
import { TestValkey } from "../../../utils/TestStores.ts"

const account = "0x00000000000000000000000000000000000b1c01" as const
const everyVenue = ["pools", "kyber", "zeroEx"] as const

layer(
  RoutePlanner.layer.pipe(
    Layer.provideMerge(TestAggregators.layer),
    Layer.provideMerge(Layer.mergeAll(PoolQuotes.layer, ReferencePrices.layerUncached)),
    Layer.provide(TestValkey()),
    Layer.provideMerge(DevnetTest.layer)
  ),
  { excludeTestServices: true } // An aggregator's 800 ms budget runs on the real clock.
)("RoutePlanner", (it) => {
  describe("plan", () => {
    it.effect("a $1,000 buy of NVDA, every venue quoting alike: the single pool, cheapest to send", () =>
      Effect.gen(function*() {
        yield* (yield* Devnet).alignPools
        const aggregators = yield* TestAggregators
        yield* aggregators.answer("kyber", "asPool")
        yield* aggregators.answer("zeroEx", "asPool")

        const { plan } = yield* (yield* RoutePlanner).plan({
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: 1_000_000_000n,
          account,
          venues: everyVenue,
          collarBps: 100
        })

        assert.deepStrictEqual(plan.route.legs.map((leg) => [leg.venue, leg.path]), [["single", ["USDC", "NVDA"]]])
        assert.deepStrictEqual(
          plan.candidates.map((candidate) => [candidate.legs.map((leg) => leg.venue).join("+"), candidate.rejected]),
          [
            ["single", null],
            ["paths", null],
            ...Array.from({ length: 9 }, () => ["single+paths", null]),
            ["kyber", null],
            ["zeroEx", null]
          ]
        )
      }))

    it.effect("Kyber 1% better than the pool: Kyber, with its calldata", () =>
      Effect.gen(function*() {
        yield* (yield* Devnet).alignPools
        const aggregators = yield* TestAggregators
        yield* aggregators.answer("kyber", "better")
        yield* aggregators.answer("zeroEx", "asPool")

        const { built, plan } = yield* (yield* RoutePlanner).plan({
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: 1_000_000_000n,
          account,
          venues: everyVenue,
          collarBps: 100
        })

        assert.deepStrictEqual([plan.route.legs.map((leg) => leg.venue), plan.choice], [["kyber"], "mostAfterGas"])
        // Kyber's router's `swap`.
        assert.strictEqual(built[0]?.slice(0, 10), "0xe21fd0e9")
      }))

    it.effect("0x paying someone else: refused, and never chosen however good its price", () =>
      Effect.gen(function*() {
        yield* (yield* Devnet).alignPools
        const aggregators = yield* TestAggregators
        yield* aggregators.answer("kyber", "asPool")
        yield* aggregators.answer("zeroEx", "payingSomeoneElse")

        const { plan } = yield* (yield* RoutePlanner).plan({
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: 1_000_000_000n,
          account,
          venues: everyVenue,
          collarBps: 100
        })
        const zeroEx = plan.candidates.find((candidate) => candidate.legs[0]!.venue === "zeroEx")!

        assert.deepStrictEqual([zeroEx.rejected, plan.route.legs.map((leg) => leg.venue)], ["notAllowed", ["single"]])
      }))

    it.effect("Kyber never answering: dropped as timed out, within the budget", () =>
      Effect.gen(function*() {
        yield* (yield* Devnet).alignPools
        const aggregators = yield* TestAggregators
        yield* aggregators.answer("kyber", "slow")
        yield* aggregators.answer("zeroEx", "fails")

        const [took, { plan }] = yield* Effect.timed((yield* RoutePlanner).plan({
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: 1_000_000_000n,
          account,
          venues: everyVenue,
          collarBps: 100
        }))

        assert.deepStrictEqual(
          plan.candidates.filter((candidate) => candidate.rejected !== null).map((candidate) => [
            candidate.legs[0]!.venue,
            candidate.rejected
          ]),
          [["kyber", "timedOut"], ["zeroEx", "quoteFailed"]]
        )
        assert.isBelow(Duration.toMillis(took), 3_000)
      }))

    it.effect("an agent on the pools only: no aggregator asked", () =>
      Effect.gen(function*() {
        yield* (yield* Devnet).alignPools

        const { plan } = yield* (yield* RoutePlanner).plan({
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: 1_000_000_000n,
          account,
          venues: ["pools"],
          collarBps: 100
        })

        assert.deepStrictEqual(
          [...new Set(plan.candidates.flatMap((candidate) => candidate.legs.map((leg) => leg.venue)))].sort(),
          ["paths", "single"]
        )
      }))

    it.effect("a sale of NVDA under a 0.2% collar: the least out within the collar, not the 0.5% default", () =>
      Effect.gen(function*() {
        yield* (yield* Devnet).alignPools

        const { plan } = yield* (yield* RoutePlanner).plan({
          tokenIn: "NVDA",
          tokenOut: "USDC",
          amountIn: 100_000_000n,
          account,
          venues: ["pools"],
          collarBps: 20
        })

        assert.strictEqual(plan.route.minOut, (plan.route.quotedOut * 9_980n + 9_999n) / 10_000n)
      }))
  })
})
