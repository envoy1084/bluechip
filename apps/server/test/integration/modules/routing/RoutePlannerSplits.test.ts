import { Devnet } from "@bluechip/devnet/Devnet"
import * as DevnetTest from "@bluechip/devnet/DevnetTest"
import { assert, describe, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { ReferencePrices } from "../../../../src/modules/market/ReferencePrices.ts"
import { PoolQuotes } from "../../../../src/modules/routing/PoolQuotes.ts"
import { RoutePlanner } from "../../../../src/modules/routing/RoutePlanner.ts"
import { TestAggregators } from "../../../utils/TestAggregators.ts"
import { TestValkey } from "../../../utils/TestStores.ts"

// A devnet of the file's own: thinning pools must not touch the worker's shared chain.
layer(
  RoutePlanner.layer.pipe(
    Layer.provideMerge(TestAggregators.layer),
    Layer.provideMerge(Layer.mergeAll(PoolQuotes.layer, ReferencePrices.layerUncached)),
    Layer.provide(TestValkey()),
    Layer.provideMerge(DevnetTest.layerIsolated)
  )
)("RoutePlanner", (it) => {
  describe("plan", () => {
    it.effect("a $3,000 buy of NVDA with both its pools about $2,000 deep: split between them", () =>
      Effect.gen(function*() {
        const devnet = yield* Devnet
        yield* devnet.alignPools
        yield* devnet.setPoolDepth(["NVDA", "USDC"], 2_000_000_000n)
        yield* devnet.setPoolDepth(["NVDA", "WETH"], 2_000_000_000n)

        const { plan } = yield* (yield* RoutePlanner).plan({
          tokenIn: "USDC",
          tokenOut: "NVDA",
          amountIn: 3_000_000_000n,
          account: "0x00000000000000000000000000000000000b1c01",
          venues: ["single", "paths"],
          collarBps: 100
        })

        assert.deepStrictEqual(
          [plan.choice, plan.route.legs.map((leg) => leg.venue)],
          ["mostAfterGas", ["single", "paths"]]
        )
      }))
  })
})
