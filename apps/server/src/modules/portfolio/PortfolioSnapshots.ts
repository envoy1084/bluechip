import { ChainClient } from "@bluechip/chain/ChainClient"
import type { ChainError } from "@bluechip/chain/ChainError"
import { readBalances } from "@bluechip/chain/funding/Balances"
import type { UserId } from "@bluechip/domain/Ids"
import type { MarketPrice, StockSymbol } from "@bluechip/domain/market/Market"
import { Usdc } from "@bluechip/domain/market/Units"
import { PortfolioPoint } from "@bluechip/domain/portfolio/Portfolio"
import { and, asc, eq, gte, lt } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type { Address } from "viem"
import { Database } from "../../platform/db/Database.ts"
import { accounts } from "../accounts/tables.ts"
import { billingPayments } from "../billing/tables.ts"
import { transfers } from "../funding/tables.ts"
import { holdingsFrom } from "./AccountBalances.ts"
import { portfolioSnapshots } from "./tables.ts"
import { valueHoldings } from "./Valuation.ts"

const KEPT = { days: 30 }

/** Every portfolio's value over time, for the 30-day chart. */
export class PortfolioSnapshots extends Context.Service<PortfolioSnapshots, {
  /**
   * Records every user's portfolio value now (one balance read per 200 accounts, at the given market prices) and drops
   * snapshots older than 30 days; returns how many accounts it valued.
   */
  readonly record: (
    prices: ReadonlyMap<StockSymbol, MarketPrice>
  ) => Effect.Effect<{ readonly accounts: number }, ChainError>
  /**
   * The user's snapshots from the last 30 days, oldest first, then `now` (the value at this moment) when given, each
   * with the cash put in by then.
   */
  readonly history: (
    userId: UserId,
    now?: { readonly at: DateTime.Utc; readonly value: Usdc } | undefined
  ) => Effect.Effect<ReadonlyArray<PortfolioPoint>>
}>()("@bluechip/server/PortfolioSnapshots") {
  static readonly layer = Layer.effect(
    PortfolioSnapshots,
    Effect.gen(function*() {
      const db = yield* Database
      const chain = yield* ChainClient

      const record = Effect.fn("PortfolioSnapshots.record")(
        function*(prices: ReadonlyMap<StockSymbol, MarketPrice>) {
          const at = yield* DateTime.now
          const owners = yield* db.select({ userId: accounts.userId, address: accounts.address }).from(accounts)
            .pipe(Effect.orDie)

          if (owners.length > 0) {
            const { balances } = yield* readBalances(chain, owners.map((owner) => owner.address as Address))
            // An account holding a stock without a price is left out, not drawn as a dip.
            const rows = owners.flatMap((owner) => {
              const portfolio = valueHoldings(
                holdingsFrom(chain.deployment, balances.get(owner.address as Address)!),
                prices,
                at
              )
              return portfolio.holdings.some((holding) => holding.price === null)
                ? []
                : [{ userId: owner.userId, at, value: portfolio.value, cash: portfolio.cash }]
            })
            if (rows.length > 0) {
              yield* db.insert(portfolioSnapshots).values(rows).onConflictDoNothing().pipe(Effect.orDie)
            }
          }

          yield* db.delete(portfolioSnapshots).where(lt(portfolioSnapshots.at, DateTime.subtract(at, KEPT))).pipe(
            Effect.orDie
          )
          return { accounts: owners.length }
        }
      )

      const history = Effect.fn("PortfolioSnapshots.history")(function*(
        userId: UserId,
        now?: { readonly at: DateTime.Utc; readonly value: Usdc } | undefined
      ) {
        const since = DateTime.subtract(yield* DateTime.now, KEPT)
        const id = userId as `user_${string}`
        const [rows, moved, paid] = yield* Effect.all([
          db.select().from(portfolioSnapshots)
            .where(and(eq(portfolioSnapshots.userId, id), gte(portfolioSnapshots.at, since)))
            .orderBy(asc(portfolioSnapshots.at)),
          db.select({ kind: transfers.kind, amount: transfers.amount, at: transfers.settledAt }).from(transfers)
            .where(and(eq(transfers.userId, id), eq(transfers.status, "confirmed"), eq(transfers.asset, "USDC"))),
          db.select({ amount: billingPayments.amount, at: billingPayments.paidAt }).from(billingPayments)
            .where(and(eq(billingPayments.userId, id), eq(billingPayments.status, "paid")))
        ]).pipe(Effect.orDie)

        // Money in and out of the account, signed, by when it moved.
        const flows = [
          ...moved.map((row) => ({ at: row.at, amount: row.kind === "deposit" ? row.amount : -row.amount })),
          ...paid.map((row) => ({ at: row.at, amount: -row.amount }))
        ].flatMap((flow) => flow.at === null ? [] : [{ at: flow.at, amount: flow.amount }])
        const depositedBy = (at: DateTime.Utc) =>
          flows.reduce((sum, flow) => DateTime.isGreaterThan(flow.at, at) ? sum : sum + flow.amount, BigInt(0))

        const points = now === undefined ? rows : [...rows, now]
        return points.map((point) =>
          new PortfolioPoint({ at: point.at, value: Usdc.make(point.value), deposited: depositedBy(point.at) })
        )
      })

      return PortfolioSnapshots.of({ record, history })
    })
  )
}
