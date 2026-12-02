// The trade box's amount: what the typed text moves in the trade's own unit (USDC spent for a buy, shares sold for a
// sell), how it reads in the other unit, Max, and what's wrong with it, as a schema the form validates with.
import type { Price } from "@bluechip/domain/market/Units"
import { Shares, sharesFor, Usdc, valueOf } from "@bluechip/domain/market/Units"
import { MINIMUM_BUY } from "@bluechip/domain/trading/Trade"
import * as Schema from "effect/Schema"
import { parseShares, parseUsdc, shareCount, usdcDollars } from "./amounts.ts"

export type TradeSide = "buy" | "sell"
export type TradeUnit = "usd" | "shares"

/** What's wrong with an amount: more than there is, or under the smallest trade. */
export type AmountProblem = "overAvailable" | "belowMinimum"

/** What the trade has to spend: cash for a buy, the stock's shares for a sell, and the price between them. */
export interface TradeFunds {
  readonly side: TradeSide
  readonly cash: bigint
  readonly held: bigint
  readonly price: Price | null
}

// A cent's worth of a holding: what a sale typed in dollars (rounded down to the cent, as Max's are) can leave behind.
const DUST_USDC = BigInt(10_000)

/**
 * What `text` in `unit` moves in the trade's own unit: USDC for a buy, shares for a sell; `null` when it can't say. A
 * sale in dollars that would leave at most a cent's worth (dollars round to the cent, as Max's do) sells every share.
 */
export const amountOf = (
  text: string,
  unit: TradeUnit,
  funds: Pick<TradeFunds, "side" | "price" | "held">
): bigint | null => {
  const typed = unit === "usd" ? parseUsdc(text) : parseShares(text)
  if (typed === null || funds.price === null) return null
  if (funds.side === "buy") return unit === "usd" ? typed : valueOf(Shares.make(typed), funds.price)
  if (unit === "shares") return typed

  const shares = sharesFor(Usdc.make(typed), funds.price)
  const left = funds.held - shares
  return left > BigInt(0) && valueOf(Shares.make(left), funds.price) <= DUST_USDC ? funds.held : shares
}

/** What's wrong with `amount` against what there is, or `null`. */
export const amountProblem = (amount: bigint | null, funds: TradeFunds): AmountProblem | null => {
  if (amount === null) return null
  if (amount > (funds.side === "buy" ? funds.cash : funds.held)) return "overAvailable"
  if (funds.side === "buy" && amount > BigInt(0) && amount < MINIMUM_BUY) return "belowMinimum"
  return null
}

/** An amount's problem in words, under its field: "That's more than your cash.", "The smallest trade is $1." */
export const amountProblemText = (problem: AmountProblem, side: TradeSide): string =>
  problem === "belowMinimum" ?
    "The smallest trade is $1." :
    side === "buy" ?
    "That's more than your cash." :
    "That's more than you have."

/** The typed amount's schema: its problem is the issue's message, for the form to say in words. */
export const tradeAmountSchema = (unit: TradeUnit, funds: TradeFunds) =>
  Schema.toStandardSchemaV1(
    Schema.String.check(Schema.makeFilter((text) => amountProblem(amountOf(text, unit, funds), funds) ?? true))
  )

// Dollars round down to the cent, so the field never holds more than there is.
const cents = (usdc: bigint) => (Number(usdc / BigInt(10_000)) / 100).toFixed(2)

/** Max: all the cash for a buy, every share for a sell, in `unit`; empty without a price. */
export const maxText = (unit: TradeUnit, funds: TradeFunds): string => {
  if (funds.price === null) return ""
  if (funds.side === "buy") {
    return unit === "usd" ? cents(funds.cash) : String(shareCount(sharesFor(Usdc.make(funds.cash), funds.price)))
  }
  return unit === "shares" ? String(shareCount(funds.held)) : cents(valueOf(Shares.make(funds.held), funds.price))
}

/**
 * The same amount said in `next`: dollars to the cent, shares to their decimals; unchanged without a price. A sale's
 * dollars that come within a cent of everything held read as every share, as `amountOf` sells them.
 */
export const textInUnit = (
  text: string,
  from: TradeUnit,
  next: TradeUnit,
  funds: Pick<TradeFunds, "side" | "price" | "held">
): string => {
  const typed = from === "usd" ? parseUsdc(text) : parseShares(text)
  const { price } = funds
  if (typed === null || price === null || from === next) return text
  if (next === "usd") return usdcDollars(valueOf(Shares.make(typed), price)).toFixed(2)
  const shares = funds.side === "sell" ? amountOf(text, "usd", funds)! : sharesFor(Usdc.make(typed), price)
  return String(shareCount(shares))
}
