import type { ChainError } from "@bluechip/chain/ChainError"
import type { UserId } from "@bluechip/domain/Ids"
import type { Portfolio } from "@bluechip/domain/portfolio/Portfolio"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type { Address } from "viem"
import { MarketPrices } from "../market/MarketPrices.ts"
import { TradeLedger } from "../trading/TradeLedger.ts"
import { AccountBalances } from "./AccountBalances.ts"
import { dayStartOf, valueHoldings } from "./Valuation.ts"

/** A user's portfolio now: their account's balances at market prices, with the day's change from their own fills. */
export class Portfolios extends Context.Service<Portfolios, {
  readonly current: (userId: UserId, account: Address) => Effect.Effect<Portfolio, ChainError>
}>()("@bluechip/server/Portfolios") {
  static readonly layer = Layer.effect(
    Portfolios,
    Effect.gen(function*() {
      const balances = yield* AccountBalances
      const market = yield* MarketPrices
      const tradeLedger = yield* TradeLedger

      const current = Effect.fn("Portfolios.current")(function*(userId: UserId, account: Address) {
        const prices = yield* market.prices
        const now = yield* DateTime.now
        const fills = yield* tradeLedger.filledSince(userId, dayStartOf(prices, now))
        const bought = new Map<string, bigint>()
        for (const fill of fills) {
          bought.set(
            fill.symbol,
            (bought.get(fill.symbol) ?? BigInt(0)) + (fill.side === "buy" ? fill.shares : -fill.shares)
          )
        }

        // Balances read before a fill another process settled hold fewer shares than today's buys: read them again,
        // or the buy's whole cost would read as the day's loss.
        let holdings = yield* balances.of(account)
        if ([...bought].some(([symbol, net]) => (holdings.get(symbol) ?? BigInt(0)) < net)) {
          yield* balances.invalidate(account)
          holdings = yield* balances.of(account)
        }
        return valueHoldings(holdings, prices, now, fills)
      })

      return Portfolios.of({ current })
    })
  )
}
