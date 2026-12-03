// How the preview's trades go to market: a made-up planner over the stock's Aerodrome pool, a path through WETH,
// KyberSwap and 0x, shaped by the trade's size so every kind of route shows (the pool for small trades, a path, an
// aggregator, then a split for the largest), with the candidates it compared and why the winner won.
import { NotTradable, QuoteUnavailable } from "@bluechip/domain/Errors"
import type { Leg } from "@bluechip/domain/intents/Intent"
import type { Quote, StockSymbol } from "@bluechip/domain/market/Market"
import { type Price, Shares, sharesFor, Usdc, valueOf } from "@bluechip/domain/market/Units"
import type { Asset } from "@bluechip/domain/policies/Rebalance"
import { buyOf, feeOn, legFees } from "@bluechip/domain/trading/Fees"
import {
  Candidate,
  type Choice,
  Route,
  RouteLeg,
  RoutePlan,
  type RouteToken,
  type RouteVenue
} from "@bluechip/domain/trading/Route"
import type { Trade } from "@bluechip/domain/trading/Trade"
import * as Result from "effect/Result"
import type { MarketSlice } from "./model.ts"
import { utc } from "./records.ts"
import { referenceOf } from "./valuation.ts"

const DOLLAR = 1_000_000

interface Shape {
  /** Each leg's venue, the hop between (or none), and its share of what goes in, in basis points. */
  readonly legs: ReadonlyArray<{ readonly venue: RouteVenue; readonly via: RouteToken | null; readonly bps: number }>
  /** Worse than Chainlink, in basis points: the pool's fee and its price impact. */
  readonly costBps: number
  /** Gas to send it, in dollars. */
  readonly gas: number
}

// Every route the planner compares, by trade size in dollars: the pool's impact grows with size; paths and
// aggregators cost more gas but less impact. The pool wins under about $220, a path to $720, KyberSwap to $1,440, and
// a split above.
const shapes = (size: number): ReadonlyArray<Shape> => [
  { legs: [{ venue: "single", via: null, bps: 10_000 }], costBps: 5 + size / 40, gas: 0.02 },
  { legs: [{ venue: "paths", via: "WETH", bps: 10_000 }], costBps: 9 + size / 150, gas: 0.04 },
  { legs: [{ venue: "kyber", via: null, bps: 10_000 }], costBps: 12 + size / 400, gas: 0.07 },
  {
    legs: [{ venue: "single", via: null, bps: 6_000 }, { venue: "kyber", via: null, bps: 4_000 }],
    costBps: 14 + size / 900,
    gas: 0.09
  }
]

const pathOf = (tokenIn: Asset, tokenOut: Asset, via: RouteToken | null): ReadonlyArray<RouteToken> =>
  via === null ? [tokenIn, tokenOut] : [tokenIn, via, tokenOut]

/**
 * The route the planner would send `amountIn` of `tokenIn` for `tokenOut` with now, every candidate it compared (0x
 * always left out: it settles without its slippage terms) and why the winner won, at Chainlink's prices (or
 * `referenceOf`'s, for a trade of the past).
 */
export const routePlanOf = (
  market: MarketSlice,
  now: number,
  trade: { readonly tokenIn: Asset; readonly tokenOut: Asset; readonly amountIn: bigint },
  referenceAt: (symbol: StockSymbol) => Price | null = (symbol) => referenceOf(market, symbol, now)?.price ?? null
): Result.Result<RoutePlan, NotTradable | QuoteUnavailable> => {
  const { amountIn, tokenIn, tokenOut } = trade
  const priceOf = (asset: Asset) =>
    asset === "USDC" ?
      { price: null, symbol: null } :
      { price: referenceAt(asset as StockSymbol), symbol: asset as StockSymbol }
  const from = priceOf(tokenIn)
  const to = priceOf(tokenOut)
  if (from.symbol === null && to.symbol === null) return Result.fail(new NotTradable({ symbol: tokenOut }))
  const missing = from.symbol !== null && from.price === null ? from.symbol : to.symbol !== null && to.price === null ?
    to.symbol :
    null
  if (missing !== null) return Result.fail(new QuoteUnavailable({ symbol: missing, reason: "noPrice" }))

  // Everything in dollars at Chainlink's price, then back into the output token.
  const usdcIn = from.price === null ? Usdc.make(amountIn) : valueOf(Shares.make(amountIn), from.price)
  const size = Number(usdcIn) / DOLLAR
  const symbol = (to.symbol ?? from.symbol)!
  if (size <= 0) return Result.fail(new QuoteUnavailable({ symbol, reason: "tooSmall" }))
  if (size > 400_000) return Result.fail(new QuoteUnavailable({ symbol, reason: "tooLarge" }))
  const out = (usdc: bigint): bigint => to.price === null ? usdc : sharesFor(Usdc.make(usdc), to.price)

  const candidates = shapes(size).map((shape) => {
    const legs = shape.legs.map(({ bps, venue, via }) => {
      const legIn = amountIn * BigInt(bps) / BigInt(10_000)
      const legUsdc = usdcIn * BigInt(bps) / BigInt(10_000)
      const quoted = out(legUsdc * BigInt(Math.round(10_000 - shape.costBps)) / BigInt(10_000))
      return new RouteLeg({ venue, path: pathOf(tokenIn, tokenOut, via), amountIn: legIn, quotedOut: quoted })
    })
    const quotedOut = legs.reduce((total, leg) => total + leg.quotedOut, BigInt(0))
    return new Candidate({
      legs,
      quotedOut,
      gasCost: out(BigInt(Math.round(shape.gas * DOLLAR))),
      rejected: null
    })
  })
  const zeroEx = new Candidate({
    legs: [new RouteLeg({ venue: "zeroEx", path: [tokenIn, tokenOut], amountIn, quotedOut: BigInt(0) })],
    quotedOut: BigInt(0),
    gasCost: BigInt(0),
    rejected: "noSlippageTerms"
  })
  const compared = [...candidates, zeroEx]

  const net = (candidate: Candidate) => candidate.quotedOut - candidate.gasCost
  const best = candidates.reduce((most, candidate) => net(candidate) > net(most) ? candidate : most)
  const single = candidates[0]!
  const choice: Choice = best === single ?
    "mostAfterGas" :
    (net(best) - net(single)) * BigInt(10_000) < net(best) ?
    "singlePoolWithinBp" :
    "mostAfterGas"
  const chosen = choice === "singlePoolWithinBp" ? single : best

  return Result.succeed(
    new RoutePlan({
      route: new Route({
        tokenIn,
        tokenOut,
        amountIn,
        legs: chosen.legs,
        quotedOut: chosen.quotedOut,
        minOut: chosen.quotedOut * BigInt(9_950) / BigInt(10_000),
        deadline: utc(now + 120_000)
      }),
      candidates: compared,
      chosen: compared.indexOf(chosen),
      choice,
      fee: null
    })
  )
}

/** What `leg` sends in and wants out, and how much goes in: a buy's USDC, a sale's or a switch's shares. */
export const routeInputOf = (leg: Leg) => ({
  tokenIn: leg.side === "buy" ? "USDC" as const : leg.symbol,
  tokenOut: leg.side === "buy" ? leg.symbol : leg.side === "switch" ? leg.to : "USDC" as const,
  amountIn: "usdc" in leg.amount ? leg.amount.usdc : leg.amount.shares
})

/** The route a trade of the past went out with, at the Chainlink price it was checked against. */
export const routeOfTrade = (market: MarketSlice, trade: Trade, leg: Leg): RoutePlan | null => {
  const at = trade.createdAt.epochMilliseconds
  const plan = routePlanOf(
    market,
    at,
    routeInputOf(leg),
    (symbol) => symbol === trade.symbol ? trade.reference : referenceOf(market, symbol, at)?.price ?? null
  )
  return Result.isSuccess(plan) ? plan.success : null
}

/** What sending `plan`'s route cost in gas, in dollars: its gas is counted in what comes out. */
export const gasUsdOf = (market: MarketSlice, plan: RoutePlan, now: number): number => {
  const gas = plan.candidates[plan.chosen]?.gasCost ?? BigInt(0)
  const out = plan.route.tokenOut
  if (out === "USDC") return Number(gas) / DOLLAR
  const price = referenceOf(market, out, now)?.price
  return price === undefined ? 0 : Number(valueOf(Shares.make(gas), price)) / DOLLAR
}

/**
 * `plan` with bluechip's fee at `bps`, as the server prices it: a buy pays from its amount, a sale on its minimum
 * out, a switch on what it sells at Chainlink's price. A plan that already has its fee keeps it.
 */
export const withFee = (market: MarketSlice, plan: RoutePlan, bps: number, now: number): RoutePlan => {
  if (plan.fee !== null) return plan
  const { amountIn, minOut, tokenIn, tokenOut } = plan.route
  const sold = tokenIn === "USDC" ? null : referenceOf(market, tokenIn as StockSymbol, now)?.price ?? null
  const usdc = tokenIn === "USDC" ?
    buyOf(Usdc.make(amountIn), bps).fee :
    tokenOut === "USDC" ?
    feeOn(Usdc.make(minOut), bps) :
    feeOn(sold === null ? Usdc.make(BigInt(0)) : valueOf(Shares.make(amountIn), sold), bps)
  return new RoutePlan({ ...plan, fee: { bps, usdc } })
}

/**
 * bluechip's fee on an operation of `quotes` at `bps`, as a prepared request says it: one fee, on the plan's larger
 * side, a sale's on its quote (`null` at no rate).
 */
export const feeOfQuotes = (
  quotes: ReadonlyArray<Quote>,
  bps: number
): { readonly bps: number; readonly usdc: Usdc } | null => {
  if (bps === 0) return null
  const fees = legFees(quotes.map((quote) => ({ side: quote.side, value: quote.usdc, minOut: quote.usdc })), bps)
  return { bps, usdc: Usdc.make(fees.reduce((total, fee) => total + fee, BigInt(0))) }
}
