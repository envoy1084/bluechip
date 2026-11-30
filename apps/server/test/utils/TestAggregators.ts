// The aggregators in tests: their APIs replaced at the edge by routes the devnet's stand-ins execute (`kyberRoute`,
// `zeroExQuote` over the devnet's own pools), each answering as the test says: what the pool quotes, a better price,
// never (to time out), an error, or calldata paying someone else (which the planner's checks refuse).
import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { kyberRoute, zeroExQuote } from "@bluechip/devnet/Aggregators"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Ref from "effect/Ref"
import { type Aggregator, AggregatorFailed, AggregatorQuotes } from "../../src/modules/routing/AggregatorQuotes.ts"
import { PoolQuotes } from "../../src/modules/routing/PoolQuotes.ts"

/** How an aggregator answers. */
export type Answer = "asPool" | "better" | "slow" | "fails" | "payingSomeoneElse"

const ELSEWHERE = "0x000000000000000000000000000000000000dEaD"

/** Sets how each aggregator answers; both answer as the pool by default. */
export class TestAggregators extends Context.Service<TestAggregators, {
  readonly answer: (aggregator: Aggregator, answer: Answer) => Effect.Effect<void>
}>()("@bluechip/server/test/TestAggregators") {
  static readonly layer = Layer.effectContext(Effect.gen(function*() {
    const deployment = yield* ChainDeployment
    const pools = yield* PoolQuotes
    const answers = yield* Ref.make<Record<Aggregator, Answer>>({ kyber: "asPool", zeroEx: "asPool" })

    const quotes = AggregatorQuotes.of({
      available: ["kyber", "zeroEx"],
      route: Effect.fnUntraced(function*(request) {
        const answer = (yield* Ref.get(answers))[request.aggregator]
        if (answer === "slow") return yield* Effect.never
        if (answer === "fails") {
          return yield* new AggregatorFailed({ aggregator: request.aggregator, cause: "503 from the API" })
        }

        const { amountsOut } = yield* pools.quote([{
          path: [request.tokenIn, request.tokenOut],
          amountIn: request.amountIn
        }])
          .pipe(Effect.orDie)
        const pooled = amountsOut[0] ?? BigInt(0)
        const quotedOut = answer === "better" ? pooled * BigInt(101) / BigInt(100) : pooled
        const swap = {
          tokenIn: request.tokenIn,
          tokenOut: request.tokenOut,
          amountIn: request.amountIn,
          minOut: pooled * BigInt(10_000 - request.toleranceBps) / BigInt(10_000),
          recipient: answer === "payingSomeoneElse" ? ELSEWHERE : request.account
        }
        const data = request.aggregator === "kyber" ? kyberRoute(deployment, swap) : zeroExQuote(deployment, swap)
        return { quotedOut, data }
      })
    })

    return Context.make(AggregatorQuotes, quotes).pipe(
      Context.add(
        TestAggregators,
        TestAggregators.of({
          answer: (aggregator, answer) => Ref.update(answers, (all) => ({ ...all, [aggregator]: answer }))
        })
      )
    )
  }))
}
