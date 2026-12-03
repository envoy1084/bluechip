import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { fillLogsOf, fillOf } from "@bluechip/chain/market/Fills"
import { fromRaw } from "@bluechip/chain/Units"
import { usdBucket } from "@bluechip/domain/analytics/Buckets"
import type { TradeSource } from "@bluechip/domain/analytics/Properties"
import { NotFound } from "@bluechip/domain/Errors"
import { LiveEvent } from "@bluechip/domain/Events"
import type { Address, AgentId, IntentId, TradeId, TxHash, UserId } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { bpsBetween, Price, priceOf, Shares, Usdc } from "@bluechip/domain/market/Units"
import { Trade, transition } from "@bluechip/domain/trading/Trade"
import { and, count as countRows, eq, inArray } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"
import { type Hex, isAddressEqual, type Log } from "viem"
import { Database, type Transaction } from "../../platform/db/Database.ts"
import { EventLog } from "../../platform/eventlog/EventLog.ts"
import { LiveEvents } from "../../platform/live/LiveEvents.ts"
import {
  count,
  record as recordMetric,
  sourceOf,
  TradesFailed,
  TradesFees,
  TradesFilled,
  TradesSize,
  TradesSlippage,
  TradesValue,
  usd,
  venueOf
} from "../../platform/telemetry/Metrics.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { intentRoutes, intents } from "../intents/tables.ts"
import { Ledger } from "../ledger/Ledger.ts"
import { AccountBalances } from "../portfolio/AccountBalances.ts"
import { type Receipt, shareOf } from "../signing/OwnerOperations.ts"
import type { Owner } from "../signing/SigningRequests.ts"
import { trades } from "./tables.ts"

export type TradeRow = typeof trades.$inferSelect

/** A trade as the API returns it. */
export const toTrade = (row: TradeRow) =>
  new Trade({
    id: row.id as TradeId,
    agentId: row.agentId as AgentId | null,
    symbol: row.symbol as StockSymbol,
    side: row.side,
    status: row.status,
    usdc: Usdc.make(row.usdc),
    shares: Shares.make(row.shares),
    price: Price.make(row.price),
    reference: Price.make(row.reference),
    referenceStatus: row.referenceStatus,
    gapBps: row.gapBps,
    txHash: row.txHash as TxHash | null,
    createdAt: row.createdAt,
    settledAt: row.settledAt
  })

/** Every trade sent, by its owner or an agent: recorded when it is sent, settled from its receipt. */
export class TradeLedger extends Context.Service<TradeLedger, {
  /** Records a trade about to be sent. */
  readonly record: (trade: typeof trades.$inferInsert) => Effect.Effect<TradeRow>
  /** The bundler took a trade recorded as `sending`: it is `confirming`; `undefined` when it had moved on already. */
  readonly accept: (row: TradeRow) => Effect.Effect<TradeRow | undefined>
  /** The trade with this id. */
  readonly row: (id: string) => Effect.Effect<TradeRow | undefined>
  /** The owner's trade with this id. */
  readonly find: (owner: Owner, id: TradeId) => Effect.Effect<Trade, NotFound>
  /**
   * Records how a sent trade ended, from its receipt (`undefined` when none came), in the caller's transaction:
   * filled with exactly what moved (read from the logs), with its intent's `IntentSettled` (its gas as recorded), or
   * failed (the money stays). Only a trade still `sending` or `confirming` in the database is settled, so two runners
   * following one receipt settle it once. Returns the trade as saved, or `undefined` when it had already ended; call
   * `told` with it once the transaction commits.
   */
  readonly settle: (
    tx: Transaction,
    row: TradeRow,
    account: Hex,
    receipt: Receipt | undefined
  ) => Effect.Effect<TradeRow | undefined>
  /**
   * The receipt of one operation as each of the trades it sent reads it, for `settle`: the gas shared between them
   * and, of the logs, only what that trade moved.
   */
  readonly receiptsOf: (receipt: Receipt, rows: ReadonlyArray<TradeRow>, account: Hex) => ReadonlyArray<Receipt>
  /** After a settlement commits: the fill to the ledger, the account's balances refreshed, and its owner told. */
  readonly told: (trade: TradeRow, account: Hex, receipt: Receipt | undefined) => Effect.Effect<void>
}>()("@bluechip/server/TradeLedger") {
  static readonly layer = Layer.effect(
    TradeLedger,
    Effect.gen(function*() {
      const db = yield* Database
      const live = yield* LiveEvents
      const balances = yield* AccountBalances
      const ledger = yield* Ledger
      const deployment = yield* ChainDeployment
      const analytics = yield* Analytics
      const events = yield* EventLog

      const record = Effect.fn("TradeLedger.record")(function*(trade: typeof trades.$inferInsert) {
        const [row] = yield* db.insert(trades).values(trade).returning().pipe(Effect.orDie)
        return row!
      })

      const accept = Effect.fn("TradeLedger.accept")(function*(trade: TradeRow) {
        const [row] = yield* db.update(trades).set({ status: "confirming" })
          .where(and(eq(trades.id, trade.id), eq(trades.status, "sending"))).returning().pipe(Effect.orDie)
        return row
      })

      const row = Effect.fn("TradeLedger.row")(function*(id: string) {
        const [row] = yield* db.select().from(trades).where(eq(trades.id, id as `trade_${string}`)).pipe(Effect.orDie)
        return row
      })

      const find = Effect.fn("TradeLedger.find")(function*(owner: Owner, id: TradeId) {
        const [row] = yield* db.select().from(trades)
          .where(and(eq(trades.id, id as `trade_${string}`), eq(trades.userId, owner.id as `user_${string}`)))
          .pipe(Effect.orDie)
        if (row === undefined) return yield* new NotFound({ resource: "trade", id })
        return toTrade(row)
      })

      // The trades' metrics, once a trade ended: its value and costs (the ledger has recorded them by now) when it
      // filled, why not otherwise.
      const measure = Effect.fnUntraced(function*(trade: TradeRow, receipt: Receipt | undefined) {
        const [intent] = trade.intentId === null ?
          [] :
          yield* db.select({
            source: intents.source,
            sourceId: intents.sourceId,
            executor: intents.executor,
            batchId: intents.batchId,
            createdAt: intents.createdAt
          }).from(intents).where(eq(intents.id, trade.intentId)).pipe(Effect.orDie)
        const executor = intent?.executor ?? (trade.agentId === null ? "owner" : "agent")
        const source = sourceOf(intent?.source ?? "owner", executor)
        yield* Effect.annotateCurrentSpan({
          "trade.side": trade.side,
          "stock.symbol": trade.symbol,
          "intent.source": source
        })

        const userId = trade.userId as UserId
        const settledAt = trade.settledAt ?? trade.createdAt
        if (trade.status !== "filled") {
          const reason = receipt === undefined ? "bundler" : "reverted"
          yield* count(TradesFailed, { reason, source })
          return yield* analytics.capture(userId, {
            _tag: "trade_failed",
            symbol: trade.symbol,
            side: trade.side,
            source: source as TradeSource,
            reason
          }, { id: trade.id, at: settledAt })
        }
        const dollars = usd(trade.usdc)
        yield* Effect.annotateCurrentSpan("trade.usd", dollars)
        const [routed] = trade.intentId === null ?
          [] :
          yield* db.select({ plan: intentRoutes.plan }).from(intentRoutes)
            .where(eq(intentRoutes.intentId, trade.intentId)).pipe(Effect.orDie)
        const venue = routed === undefined ? null : venueOf(routed.plan.route)
        const traded = { side: trade.side, source, executor, symbol: trade.symbol }
        yield* count(TradesFilled, { ...traded, venue: venue ?? "unknown" })
        yield* recordMetric(TradesValue, dollars, traded)
        yield* recordMetric(TradesSize, dollars, { side: trade.side, source })
        yield* recordMetric(TradesSlippage, trade.gapBps, { side: trade.side, symbol: trade.symbol })

        const costs = yield* row(trade.id)
        const gasPaidBy = costs?.gasPaidBy ?? "unknown"
        if (costs?.fee != null) {
          yield* recordMetric(TradesFees, usd(costs.fee), { kind: "pool", gas_paid_by: gasPaidBy })
        }
        if (costs?.slippage != null) {
          yield* recordMetric(TradesFees, usd(costs.slippage), { kind: "slippage", gas_paid_by: gasPaidBy })
        }

        const [filled] = yield* db.select({ count: countRows() }).from(trades)
          .where(and(eq(trades.userId, trade.userId), eq(trades.status, "filled"))).pipe(Effect.orDie)
        const fills = filled?.count ?? 1
        const asked = intent?.createdAt ?? trade.createdAt
        yield* analytics.capture(userId, {
          _tag: "trade_filled",
          symbol: trade.symbol,
          side: trade.side,
          usd: dollars,
          usd_bucket: usdBucket(dollars),
          source: source as TradeSource,
          executor,
          agent_id: trade.agentId,
          automation_id: intent?.source === "automation" ? intent.sourceId : null,
          batch_id: intent?.batchId ?? null,
          slippage_bps: trade.gapBps,
          fee_usd: costs?.fee == null ? 0 : usd(costs.fee),
          venue,
          route_choice: routed?.plan.choice ?? null,
          gas_sponsored: gasPaidBy === "sponsor",
          is_first: fills === 1,
          seconds_to_fill: Math.max(0, (DateTime.toEpochMillis(settledAt) - DateTime.toEpochMillis(asked)) / 1000)
        }, {
          id: trade.id,
          at: settledAt,
          set: { trades_count: fills },
          setOnce: { first_trade_at: DateTime.formatIso(settledAt) }
        })
      })

      // What a trade pays with and what it gets.
      const tokensOf = (row: TradeRow) => {
        const stock = deployment.stocks.find((candidate) => candidate.symbol === row.symbol)!
        return row.side === "buy"
          ? { tokenIn: deployment.usdc, tokenOut: stock.token }
          : { tokenIn: stock.token, tokenOut: deployment.usdc }
      }

      // The USDC Circle's paymaster takes for gas (and gives back) is no trade's: it's the operation's gas, recorded by
      // `GasPolicy.record`.
      const paymaster = deployment.gas.circlePaymaster
      const isGasPayment = (log: Log) => {
        if (paymaster === null || !isAddressEqual(log.address, deployment.usdc) || log.topics.length < 3) return false
        const [, from, to] = log.topics
        return [from, to].some((topic) => topic !== undefined && isAddressEqual(`0x${topic.slice(26)}`, paymaster))
      }

      const receiptsOf = (receipt: Receipt, rows: ReadonlyArray<TradeRow>, account: Hex) => {
        const logs = fillLogsOf(receipt.logs.filter((log) => !isGasPayment(log)), rows.map(tokensOf), account)
        return rows.map((_, index) => ({ ...shareOf(receipt, index, rows.length), logs: logs[index]! }))
      }

      const settle = Effect.fn("TradeLedger.settle")(
        function*(tx: Transaction, row: TradeRow, account: Hex, receipt: Receipt | undefined) {
          yield* Effect.annotateCurrentSpan({ "trade.id": row.id, "user.id": row.userId })
          const fill = receipt?.success === true ? fillOf(receipt.logs, tokensOf(row), account) : undefined
          const next = transition(row.status, { _tag: fill === undefined ? "Failed" : "Filled" })
          if (Result.isFailure(next)) {
            yield* Effect.logWarning(`Trade ${row.id}: ${next.failure}`)
            return undefined
          }

          // What a fill moved, in the app's units (rounded down, as balances are read): USDC and shares, the price they
          // make and its gap to Chainlink.
          const usdc = fill === undefined ? undefined : Usdc.make(
            fromRaw(deployment, "USDC", row.side === "buy" ? fill.amountIn : fill.amountOut, "down")
          )
          const shares = fill === undefined ? undefined : Shares.make(
            fromRaw(deployment, row.symbol as StockSymbol, row.side === "buy" ? fill.amountOut : fill.amountIn, "down")
          )
          const filled = usdc === undefined || shares === undefined ? {} : {
            usdc,
            shares,
            price: priceOf(usdc, shares),
            // Paying above the reference is worse for a buyer; receiving below it is worse for a seller.
            gapBps: row.side === "buy"
              ? bpsBetween(priceOf(usdc, shares), row.reference)
              : bpsBetween(row.reference, priceOf(usdc, shares))
          }
          const [updated] = yield* tx.update(trades).set({
            status: next.success,
            txHash: receipt?.txHash ?? null,
            settledAt: yield* DateTime.now,
            ...filled
          }).where(and(eq(trades.id, row.id), inArray(trades.status, ["sending", "confirming"]))).returning().pipe(
            Effect.orDie
          )
          if (updated === undefined) return undefined

          if (updated.status === "filled" && updated.intentId !== null) {
            yield* events.append(tx, {
              _tag: "IntentSettled",
              intentId: updated.intentId as IntentId,
              tradeId: updated.id as TradeId,
              amountIn: updated.side === "buy" ? updated.usdc : updated.shares,
              amountOut: updated.side === "buy" ? updated.shares : updated.usdc,
              gasUsd: receipt?.gas.usd ?? 0
            }, { userId: row.userId as UserId, account: account as Address })
          }
          return updated
        }
      )

      const told = Effect.fn("TradeLedger.told")(
        function*(trade: TradeRow, account: Hex, receipt: Receipt | undefined) {
          // The ledger catches up on its next repair if this is cut off; the trade's own record never waits on it.
          yield* ledger.recordFill(trade, receipt?.gas).pipe(
            Effect.catchCause((cause) => Effect.logWarning(`Trade ${trade.id}: the ledger couldn't record it`, cause))
          )
          yield* measure(trade, receipt)

          // Fresh balances before the events, so a client that refetches on them sees the new holdings.
          yield* balances.invalidate(account)
          yield* events.wake
          yield* live.publish(LiveEvent.cases.TradeUpdated.make({ trade: toTrade(trade) }), trade.userId as UserId)
          yield* live.publish(LiveEvent.cases.PortfolioChanged.make({}), trade.userId as UserId)
        }
      )

      return TradeLedger.of({ record, accept, row, find, settle, receiptsOf, told })
    })
  )
}
