import { ChainDeployment } from "@bluechip/chain/ChainDeployment"
import { feeCall, routeCalls } from "@bluechip/chain/market/Calls"
import { shapeOf } from "@bluechip/chain/market/Candidates"
import { SHAPE_GAS } from "@bluechip/chain/market/Gas"
import { usdBucket } from "@bluechip/domain/analytics/Buckets"
import {
  Conflict,
  InsufficientCash,
  InsufficientShares,
  type NotFound,
  NotTradable,
  type Paused,
  PriceCheckFailed,
  QuoteUnavailable,
  type SignatureRejected,
  Unavailable
} from "@bluechip/domain/Errors"
import type { Address, SigningRequestId, UserId } from "@bluechip/domain/Ids"
import { Leg } from "@bluechip/domain/intents/Intent"
import { Quote, type StockSymbol } from "@bluechip/domain/market/Market"
import { bpsBetween, Shares, Usdc } from "@bluechip/domain/market/Units"
import type { Asset } from "@bluechip/domain/policies/Rebalance"
import { legFees, routedAmounts } from "@bluechip/domain/trading/Fees"
import { RoutePlan } from "@bluechip/domain/trading/Route"
import { MINIMUM_BUY, type Trade, TradeRequest, type TradeWarning } from "@bluechip/domain/trading/Trade"
import type { AuthenticationCredential } from "@bluechip/domain/WebAuthn"
import { and, asc, eq, inArray, isNotNull, ne } from "drizzle-orm"
import * as Array from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import { typeid } from "typeid-js"
import type { Hex } from "viem"
import { Database } from "../../platform/db/Database.ts"
import { Switches } from "../../platform/switches/Switches.ts"
import { Accounts } from "../accounts/Accounts.ts"
import { accounts } from "../accounts/tables.ts"
import { Analytics } from "../analytics/Analytics.ts"
import { type IntentRow, IntentStore } from "../intents/IntentStore.ts"
import { type Need, Reservations } from "../intents/Reservations.ts"
import { MarketPrices } from "../market/MarketPrices.ts"
import { Quoter } from "../market/Quoter.ts"
import { Entitlements } from "../plans/Entitlements.ts"
import { AccountBalances } from "../portfolio/AccountBalances.ts"
import { RoutePlanner } from "../routing/RoutePlanner.ts"
import { Sender } from "../sending/Sender.ts"
import { OwnerOperations, type OwnerPasskey, type Receipt } from "../signing/OwnerOperations.ts"
import { type Owner, type SigningRequestRow, SigningRequests } from "../signing/SigningRequests.ts"
import { trades } from "./tables.ts"
import { toTrade, TradeLedger, type TradeRow } from "./TradeLedger.ts"

// The fair-price check: how much worse than Chainlink a trade may be. Tighter while prices are paused (weekends,
// holidays), when Chainlink's is the last price before the pause and the pool may have drifted.
const LIVE_LIMIT_BPS = 100
const PAUSED_LIMIT_BPS = 50
// The stock market and Chainlink this far apart deserve a second look before signing.
const APART_BPS = 100
// Alpaca's free feed goes quiet after hours: an old last trade says nothing about how far apart they are.
const RECENT_TRADE = Duration.minutes(30)
// The swap's own deadline: past the signing window, so a signed trade can't fill at an old price much later. Counted
// from the chain's latest block, since the swap checks it against `block.timestamp`, not the server's clock.
// Your account trades through every venue; the tolerance is the planner's default.
const ACCOUNT_VENUES = ["pools", "kyber", "zeroEx"] as const
const ACCOUNT_COLLAR_BPS = LIVE_LIMIT_BPS

/** The intent a trade carries out, and whether it is yours or an agent's trade you approved. */
export type TradeLink = {
  readonly intentId: string
  readonly agentId: string | null
  readonly source: "owner" | "approval"
}

/** One trade of an owner operation: what to trade, and the intent it carries out. */
type OwnerLeg = {
  readonly leg: Leg
  readonly link: TradeLink
}

/**
 * Buying and selling with the account's passkey: `prepare` reads balances, quotes the pools, checks each price
 * against Chainlink and builds one user operation for every leg (approve, swap each; sells first, so their cash pays
 * for the buys); `confirm` checks the passkey's signature and sends it; each trade is then followed to its receipt,
 * where its fill is read, in the background (and again after a restart).
 */
export class Trades extends Context.Service<Trades, {
  readonly prepare: (
    owner: Owner,
    requestId: string,
    legs: ReadonlyArray<OwnerLeg>
  ) => Effect.Effect<
    { readonly request: TradeRequest; readonly quotes: ReadonlyArray<Quote> },
    | InsufficientCash
    | InsufficientShares
    | NotTradable
    | QuoteUnavailable
    | PriceCheckFailed
    | NotFound
    | Conflict
    | Paused
    | Unavailable
  >
  /**
   * Sends trades signed with your passkey, and returns the first. One prepared for an intent that has moved on while
   * you signed (an approval that expired or was declined, or its agent paused) is refused with `Conflict`, never sent.
   */
  readonly confirm: (
    owner: Owner,
    id: SigningRequestId,
    credential: typeof AuthenticationCredential.Type
  ) => Effect.Effect<Trade, NotFound | Conflict | SignatureRejected | Unavailable>
  /**
   * bluechip's fee on `legs` sent together now, as `prepare` would charge it (one fee, on the plan's larger side):
   * nothing is prepared, held or sent; `null` at no rate.
   */
  readonly feeOf: (
    owner: Owner,
    legs: ReadonlyArray<Leg>
  ) => Effect.Effect<
    { readonly bps: number; readonly usdc: Usdc } | null,
    NotTradable | QuoteUnavailable | Paused | Unavailable
  >
  /** The route a trade of yours would go with now, across every venue, and why: nothing is prepared or sent. */
  readonly route: (
    owner: Owner,
    trade: { readonly tokenIn: Asset; readonly tokenOut: Asset; readonly amountIn: bigint }
  ) => Effect.Effect<RoutePlan, NotTradable | QuoteUnavailable | Paused | Unavailable>
}>()("@bluechip/server/Trades") {
  static readonly layer = Layer.effect(
    Trades,
    Effect.gen(function*() {
      const db = yield* Database
      const owners = yield* Accounts
      const balances = yield* AccountBalances
      const market = yield* MarketPrices
      const quoter = yield* Quoter
      const planner = yield* RoutePlanner
      const deployment = yield* ChainDeployment
      const ledger = yield* TradeLedger
      const intents = yield* IntentStore
      const operations = yield* OwnerOperations
      const signing = yield* SigningRequests
      const scope = yield* Effect.scope
      const analytics = yield* Analytics
      const switches = yield* Switches
      const reservations = yield* Reservations
      const sender = yield* Sender
      const entitlements = yield* Entitlements

      // Each leg of a request as its payload keeps it: the trade, its quote, and the intent it carries out.
      const PreparedLegs = Schema.fromJsonString(Schema.toCodecJson(Schema.Array(Schema.Struct({
        leg: Leg,
        quote: Quote,
        intentId: Schema.String,
        agentId: Schema.NullOr(Schema.String),
        source: Schema.Literals(["owner", "approval"]),
        /** bluechip's fee on the leg, and its rate (`legFees`). */
        fee: Usdc,
        feeBps: Schema.Int
      }))))

      const legsOf = (row: SigningRequestRow) => Schema.decodeSync(PreparedLegs)(row.payload["legs"]!)

      const toTradeRequest = Effect.fnUntraced(function*(row: SigningRequestRow) {
        const legs = legsOf(row)
        const quotes = legs.map((prepared) => prepared.quote)
        const fee = legs.reduce((total, prepared) => total + prepared.fee, BigInt(0))
        return {
          request: new TradeRequest({
            id: row.id as SigningRequestId,
            options: yield* signing.webAuthnOptions(row),
            quote: quotes[0]!,
            warnings: row.payload["warnings"] === "" ? [] : row.payload["warnings"]!.split(",") as Array<TradeWarning>,
            fee: legs[0]!.feeBps === 0 ? null : { bps: legs[0]!.feeBps, usdc: Usdc.make(fee) },
            deploysAccount: row.deploysAccount,
            expiresAt: row.expiresAt
          }),
          quotes
        }
      })

      // Follows sent trades (one operation) to its receipt in the background: how each ended, and its intent with it,
      // then lets go of what its signing request held (after a restart, its hold just runs out).
      const track = Effect.fnUntraced(
        function*(
          rows: ReadonlyArray<TradeRow>,
          owner: Owner,
          passkey: OwnerPasskey,
          held: SigningRequestId | undefined
        ) {
          const outcome = yield* operations.wait(passkey, rows[0]!.userOpHash as Hex).pipe(Effect.result)
          const receipt = outcome._tag === "Success" ? outcome.success : undefined

          // Each trade, its intent's end and its event, in one transaction.
          const settled = yield* db.transaction((tx) =>
            Effect.gen(function*() {
              const settled: Array<{ readonly trade: TradeRow; readonly receipt: Receipt | undefined }> = []
              const shares = receipt && ledger.receiptsOf(receipt, rows, owner.account as Hex)
              for (const [index, row] of rows.entries()) {
                const share = shares?.[index]
                const saved = yield* ledger.settle(tx, row, owner.account as Hex, share)
                if (saved === undefined) continue
                settled.push({ trade: saved, receipt: share })
                if (saved.intentId === null) continue

                const intent = yield* intents.find(saved.intentId)
                if (intent === undefined) continue
                yield* intents.advance(intent, { _tag: saved.status === "filled" ? "Filled" : "Failed" }).pipe(
                  Effect.catchTag("Conflict", () => Effect.void)
                )
              }
              return settled
            })
          ).pipe(Effect.orDie)
          if (held !== undefined) yield* reservations.release(held)
          for (const { receipt: share, trade } of settled) yield* ledger.told(trade, owner.account as Hex, share)
        },
        Effect.forkIn(scope),
        Effect.asVoid
      )

      // Your own trades still in flight, picked up after a restart (an agent's are followed by its desk). Every runner
      // does this: a settlement is conditional on the trade's status, so the first to settle it wins.
      const pending = yield* db.select().from(trades)
        .innerJoin(accounts, eq(accounts.userId, trades.userId))
        .where(and(
          inArray(trades.status, ["sending", "confirming"]),
          isNotNull(trades.userOpHash),
          ne(trades.source, "agent")
        ))
        .orderBy(asc(trades.createdAt), asc(trades.id))
        .pipe(Effect.orDie)
      const operationsPending = Array.groupBy(pending, ({ trades: row }) => row.userOpHash!)
      for (const operation of Object.values(operationsPending)) {
        const account = operation[0]!.accounts
        const owner = { id: account.userId as UserId, account: account.address as Address }
        yield* track(operation.map((row) => row.trades), owner, yield* owners.ownerPasskey(owner.id), undefined)
      }

      // Each leg's route across every venue at its quote, and bluechip's fee on each (one fee, on the plan's larger
      // side): a paying buy routes its amount less the fee, a sale pays on its route's minimum out.
      const routeWithFees = Effect.fnUntraced(function*(
        owner: Owner,
        legs: ReadonlyArray<Leg>,
        quotes: ReadonlyArray<Quote>
      ) {
        const feeBps = yield* entitlements.feeBps(owner.id)
        const feeLegs = legs.map((leg, index) => ({ side: leg.side, value: quotes[index]!.usdc }))
        const routed = routedAmounts(feeLegs, feeBps)
        const routes = yield* Effect.forEach(legs, (leg, index) =>
          planner.plan({
            tokenIn: leg.side === "buy" ? "USDC" : leg.symbol,
            tokenOut: leg.side === "buy" ? leg.symbol : leg.side === "switch" ? leg.to : "USDC",
            amountIn: routed[index] ?? ("usdc" in leg.amount ? leg.amount.usdc : leg.amount.shares),
            account: owner.account as Hex,
            venues: ACCOUNT_VENUES,
            collarBps: ACCOUNT_COLLAR_BPS
          }).pipe(
            Effect.catchTags({
              NoRoute: () => Effect.fail(new QuoteUnavailable({ symbol: leg.symbol, reason: "poolError" })),
              ChainError: () => Effect.fail(new Unavailable({ dependency: "chain", retryAfterSeconds: 5 }))
            })
          ))
        const fees = legFees(
          feeLegs.map((leg, index) => ({ ...leg, minOut: Usdc.make(routes[index]!.plan.route.minOut) })),
          feeBps
        )
        return { feeBps, fees, routes }
      })

      const feeOf = Effect.fn("Trades.feeOf")(function*(owner: Owner, legs: ReadonlyArray<Leg>) {
        yield* switches.require(
          "trading",
          legs.flatMap((leg) => leg.side === "switch" ? [leg.symbol, leg.to] : [leg.symbol])
        )
        const quotes = yield* Effect.forEach(legs, (leg) =>
          quoter.quote(
            "usdc" in leg.amount
              ? { symbol: leg.symbol, side: "buy", usdc: leg.amount.usdc }
              : { symbol: leg.symbol, side: "sell", shares: leg.amount.shares }
          ))
        const { feeBps, fees } = yield* routeWithFees(owner, legs, quotes)
        if (feeBps === 0) return null
        return { bps: feeBps, usdc: Usdc.make(fees.reduce((total, each) => total + each, BigInt(0))) }
      })

      const prepare = Effect.fn("Trades.prepare")(
        function*(owner: Owner, requestId: string, legs: ReadonlyArray<OwnerLeg>) {
          yield* switches.require(
            "trading",
            legs.flatMap(({ leg }) => leg.side === "switch" ? [leg.symbol, leg.to] : [leg.symbol])
          )

          // Sells first: their cash is there for the buys. A switch pays in the other stock, never in cash.
          const ordered = [
            ...legs.filter(({ leg }) => leg.side === "sell"),
            ...legs.filter(({ leg }) => leg.side === "switch"),
            ...legs.filter(({ leg }) => leg.side === "buy")
          ]
          for (const { leg } of ordered) {
            for (const symbol of leg.side === "switch" ? [leg.symbol, leg.to] : [leg.symbol]) {
              const stock = deployment.stocks.find((candidate) => candidate.symbol === symbol)
              if (stock?.pool == null) return yield* new NotTradable({ symbol })
            }
            if ("usdc" in leg.amount && leg.amount.usdc < MINIMUM_BUY) {
              return yield* new QuoteUnavailable({ symbol: leg.symbol, reason: "belowMinimum" })
            }
          }

          const amountOf = (leg: Leg) => "usdc" in leg.amount ? leg.amount.usdc : leg.amount.shares
          const existing = yield* signing.findPrepared(owner, requestId, (payload) => {
            const prepared = Schema.decodeUnknownOption(PreparedLegs)(payload["legs"])
            return Option.isSome(prepared) && prepared.value.length === ordered.length &&
              prepared.value.every(({ intentId, leg }, index) => {
                const asked = ordered[index]!
                return intentId === asked.link.intentId && leg.symbol === asked.leg.symbol &&
                  leg.side === asked.leg.side && amountOf(leg) === amountOf(asked.leg)
              })
          })
          if (Option.isSome(existing)) return yield* toTradeRequest(existing.value)

          const unavailable = () => Effect.fail(new Unavailable({ dependency: "chain", retryAfterSeconds: 5 }))
          yield* balances.invalidate(owner.account as Hex)
          const holdings = yield* balances.of(owner.account as Hex).pipe(Effect.catchTag("ChainError", unavailable))

          // Each sale within the shares held; the buys within the cash held and, once quoted, what the sales pay.
          for (const { leg } of ordered) {
            if (!("shares" in leg.amount)) continue
            const held = holdings.get(leg.symbol) ?? BigInt(0)
            if (leg.amount.shares > held) return yield* new InsufficientShares({ symbol: leg.symbol, available: held })
          }
          const cash = holdings.get("USDC") ?? BigInt(0)
          const buying = ordered.reduce((sum, { leg }) => "usdc" in leg.amount ? sum + leg.amount.usdc : sum, BigInt(0))
          const selling = ordered.some(({ leg }) => leg.side === "sell")
          if (!selling && buying > cash) return yield* new InsufficientCash({ available: cash })

          // A sale's dollars are known only once quoted: a failed one counts in the smallest range.
          const quotes = yield* Effect.forEach(ordered, ({ leg }, index) =>
            quoter.quote(
              "usdc" in leg.amount
                ? { symbol: leg.symbol, side: "buy", usdc: leg.amount.usdc }
                : { symbol: leg.symbol, side: "sell", shares: leg.amount.shares }
            ).pipe(
              Effect.tap((quote) =>
                analytics.capture(owner.id, {
                  _tag: "quote_requested",
                  symbol: leg.symbol,
                  side: leg.side === "switch" ? "sell" : leg.side,
                  usd_bucket: usdBucket(Number(quote.usdc) / 1e6)
                }, { id: `${requestId}:${index}` })
              ),
              Effect.tapError((error) =>
                analytics.capture(owner.id, {
                  _tag: "quote_failed",
                  symbol: leg.symbol,
                  side: leg.side === "switch" ? "sell" : leg.side,
                  usd_bucket: usdBucket("usdc" in leg.amount ? Number(leg.amount.usdc) / 1e6 : 0),
                  reason: error._tag === "QuoteUnavailable" ? error.reason : "notTradable"
                }, { id: `${requestId}:${index}` })
              )
            ))
          const fromSales = quotes.reduce(
            (sum, quote, index) => ordered[index]!.leg.side === "sell" ? sum + quote.minimumOut : sum,
            BigInt(0)
          )
          if (buying > cash + fromSales) return yield* new InsufficientCash({ available: cash })

          const now = yield* DateTime.now
          const marketPrices = yield* market.prices
          const warnings = new Set<TradeWarning>()
          for (const quote of quotes) {
            const limitBps = quote.reference.status === "paused" ? PAUSED_LIMIT_BPS : LIVE_LIMIT_BPS
            if (quote.reference.status === "stale" || quote.gapBps > limitBps) {
              return yield* new PriceCheckFailed({
                symbol: quote.symbol,
                reason: quote.reference.status === "stale" ? "stale" : "gap",
                gapBps: quote.gapBps,
                limitBps
              })
            }

            if (quote.reference.status === "paused") warnings.add("pricesPaused")
            const price = marketPrices.get(quote.symbol)
            const recent = price !== undefined &&
              Duration.isLessThan(DateTime.distance(price.tradedAt, now), RECENT_TRADE)
            if (recent && Math.abs(bpsBetween(price.price, quote.reference.price)) > APART_BPS) {
              warnings.add("marketApart")
            }
          }

          // Each leg's route across every venue, recorded with its intent; a paying buy routes its amount less the fee.
          const { feeBps, fees, routes } = yield* routeWithFees(owner, ordered.map(({ leg }) => leg), quotes)
          const fee = fees.reduce((total, each) => total + each, BigInt(0))
          // A switch pays its fee from cash: it has to be there, beside the buys.
          const switchFees = fees.reduce(
            (total, each, index) => ordered[index]!.leg.side === "switch" ? total + each : total,
            BigInt(0)
          )
          if (switchFees > BigInt(0) && buying + switchFees > cash + fromSales) {
            return yield* new InsufficientCash({ available: cash })
          }
          const planned = routes.map((route, index) => ({
            ...route,
            plan: new RoutePlan({ ...route.plan, fee: { bps: feeBps, usdc: fees[index]! } })
          }))
          for (const [index, { link }] of ordered.entries()) {
            const intent = yield* intents.find(link.intentId)
            if (intent !== undefined) yield* intents.routed(intent, planned[index]!)
          }
          const row = yield* signing.create(owner, {
            requestId,
            kind: "trade",
            payload: {
              legs: Schema.encodeSync(PreparedLegs)(ordered.map(({ leg, link }, index) => ({
                leg,
                quote: quotes[index]!,
                intentId: link.intentId,
                agentId: link.agentId,
                source: link.source,
                fee: fees[index]!,
                feeBps
              }))),
              warnings: [...warnings].join(",")
            },
            calls: [
              ...planned.flatMap((route) =>
                routeCalls(deployment, route.plan.route, {
                  recipient: owner.account as Hex,
                  built: route.built,
                  revokeAllowances: true
                })
              ),
              ...(fee > BigInt(0) ? [feeCall(deployment, fee)] : [])
            ],
            // A swap's estimate comes in short (Aerodrome's swap hook): at least twice each leg's measured gas.
            minCallGas: planned.flatMap((route) => route.plan.route.legs)
              .reduce((total, leg) => total + SHAPE_GAS[shapeOf(leg)] * BigInt(2), BigInt(0))
          })
          return yield* toTradeRequest(row)
        }
      )

      const confirm = Effect.fn("Trades.confirm")(function*(
        owner: Owner,
        id: SigningRequestId,
        credential: typeof AuthenticationCredential.Type
      ) {
        const { passkey, request } = yield* signing.claim(owner, id, "trade", credential)
        const prepared = legsOf(request)

        // Every leg's intent still waiting for this signature, or none is sent.
        const waiting: Array<IntentRow | undefined> = []
        for (const item of prepared) {
          const intent = yield* intents.find(item.intentId)
          if (intent !== undefined && intent.status !== "awaitingSignature") {
            return yield* new Conflict({ reason: "intentClosed" })
          }
          waiting.push(intent)
        }
        // Every trade is written with its operation's hash before it goes out, as an agent's is: a restart in between
        // follows the operation (and finds it gone) instead of losing a trade that was sent.
        const userOpHash = request.hash as Hex
        const now = yield* DateTime.now
        const recorded: Array<TradeRow> = []
        for (const item of prepared) {
          const { quote } = item
          recorded.push(
            yield* ledger.record({
              id: typeid("trade").toString() as `trade_${string}`,
              userId: owner.id as `user_${string}`,
              intentId: item.intentId as `intent_${string}`,
              agentId: item.agentId as `agent_${string}` | null,
              source: item.source,
              symbol: quote.symbol,
              side: quote.side,
              switchTo: item.leg.side === "switch" ? item.leg.to : null,
              status: "sending",
              usdc: quote.usdc,
              shares: quote.shares,
              price: quote.price,
              reference: quote.reference.price,
              referenceStatus: quote.reference.status,
              gapBps: quote.gapBps,
              bluechipFee: item.fee,
              feeBps: item.feeBps,
              userOpHash,
              createdAt: now
            })
          )
        }

        // Nothing went out: each trade failed, and its intent with it.
        const unsent = Effect.fnUntraced(function*(claimed: ReadonlyArray<IntentRow | undefined>) {
          const failed = yield* db.transaction((tx) =>
            Effect.gen(function*() {
              const failed: Array<TradeRow> = []
              for (const row of recorded) {
                const saved = yield* ledger.settle(tx, row, owner.account as Hex, undefined)
                if (saved !== undefined) failed.push(saved)
              }
              return failed
            })
          ).pipe(Effect.orDie)
          for (const intent of claimed) {
            if (intent !== undefined) yield* intents.advance(intent, { _tag: "Failed" }).pipe(Effect.ignore)
          }
          yield* reservations.release(id)
          for (const trade of failed) yield* ledger.told(trade, owner.account as Hex, undefined)
        })

        // Claimed for sending first: a decline or an expiry landing during the send then loses with a conflict, and
        // never the reverse (a trade sent for an intent that says declined).
        const sending: Array<IntentRow | undefined> = []
        for (const [index, intent] of waiting.entries()) {
          if (intent === undefined) {
            sending.push(undefined)
            continue
          }
          const signed = yield* intents.advance(intent, { _tag: "Signed" }, {
            userOpHash,
            tradeId: recorded[index]!.id
          }).pipe(Effect.result)
          if (signed._tag === "Failure") {
            yield* unsent(sending)
            return yield* signed.failure
          }
          sending.push(signed.success)
        }

        // What it spends, held until its receipt so the agents' lanes don't spend it too: the shares it sells, and the
        // cash its buys need beyond the least its sales bring. It was checked when prepared, so it goes out whatever
        // the agents hold now.
        const shares = new Map<string, bigint>()
        let cash = BigInt(0)
        for (const { leg, quote } of prepared) {
          if (quote.side === "sell") {
            shares.set(quote.symbol, (shares.get(quote.symbol) ?? BigInt(0)) + quote.shares)
            if (leg.side === "sell") cash -= quote.minimumOut
          } else {
            cash += quote.usdc
          }
        }
        const needs: Array<Need> = [...shares].map(([asset, amount]) => ({ asset: asset as Need["asset"], amount }))
        if (cash > BigInt(0)) needs.push({ asset: "USDC", amount: cash })
        yield* reservations.reserve(
          { holder: id, userId: owner.id, account: owner.account as Hex },
          needs,
          DateTime.addDuration(now, sender.holdFor),
          { force: true }
        ).pipe(
          Effect.catchTag("ChainError", (error) => Effect.logWarning(`Trades of ${id}: nothing could be held`, error))
        )

        const sent = yield* operations.send(passkey, request.userOperation, credential, {
          userId: owner.id,
          kind: "trade",
          priority: "yours"
        }).pipe(Effect.result)
        if (sent._tag === "Failure") {
          yield* unsent(sending)
          return yield* sent.failure
        }

        const rows: Array<TradeRow> = []
        for (const [index, row] of recorded.entries()) {
          rows.push((yield* ledger.accept(row)) ?? row)
          const { quote } = prepared[index]!
          yield* analytics.capture(owner.id, {
            _tag: "trade_signed",
            symbol: quote.symbol,
            side: quote.side,
            usd_bucket: usdBucket(Number(quote.usdc) / 1e6)
          }, { id: row.id, at: now })

          const intent = sending[index]
          if (intent === undefined) continue
          // Sent: the trade is followed whatever the intent says now.
          yield* intents.advance(intent, { _tag: "Accepted" }).pipe(
            Effect.catchTag("Conflict", () => Effect.logWarning(`Intent ${intent.id} moved on while it was sent`))
          )
        }

        yield* track(rows, owner, passkey, id)
        return toTrade(rows[0]!)
      })

      const route = Effect.fn("Trades.route")(function*(
        owner: Owner,
        trade: { readonly tokenIn: Asset; readonly tokenOut: Asset; readonly amountIn: bigint }
      ) {
        const stock = trade.tokenIn === "USDC" ? trade.tokenOut : trade.tokenIn
        if (trade.tokenIn === trade.tokenOut) return yield* new NotTradable({ symbol: stock })
        yield* switches.require(
          "trading",
          [trade.tokenIn, trade.tokenOut].flatMap((asset) => asset === "USDC" ? [] : [asset])
        )
        // What the trade would pay bluechip, as `prepare` charges it: a buy from its amount, a sale on its minimum out,
        // a switch on what it sells at its quote.
        const feeBps = yield* entitlements.feeBps(owner.id)
        const side = trade.tokenIn === "USDC" ? "buy" : trade.tokenOut === "USDC" ? "sell" : "switch"
        const value = side === "switch" ?
          (yield* quoter.quote({
            symbol: trade.tokenIn as StockSymbol,
            side: "sell",
            shares: Shares.make(trade.amountIn)
          }))
            .usdc :
          Usdc.make(trade.amountIn)
        const feeLeg = { side, value } as const
        const planned = yield* planner.plan({
          ...trade,
          amountIn: routedAmounts([feeLeg], feeBps)[0] ?? trade.amountIn,
          account: owner.account as Hex,
          venues: ACCOUNT_VENUES,
          collarBps: ACCOUNT_COLLAR_BPS
        }).pipe(
          Effect.catchTags({
            NoRoute: () => Effect.fail(new QuoteUnavailable({ symbol: stock, reason: "poolError" })),
            ChainError: () => Effect.fail(new Unavailable({ dependency: "chain", retryAfterSeconds: 5 }))
          })
        )
        const [fee] = legFees([{ ...feeLeg, minOut: Usdc.make(planned.plan.route.minOut) }], feeBps)
        return new RoutePlan({ ...planned.plan, fee: { bps: feeBps, usdc: fee! } })
      })

      return Trades.of({ prepare, confirm, feeOf, route })
    })
  )
}
