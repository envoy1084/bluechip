// The trade box's amount: what the typed text moves in the trade's own unit (USDC spent for a buy, shares sold for a
// sell), how it reads in the other unit, Max, and what's wrong with it, as a schema the form validates with.
import type { Price } from "@bluechip/domain/market/Units"
import { Shares, sharesFor, Usdc, valueOf } from "@bluechip/domain/market/Units"
import { MINIMUM_BUY } from "@bluechip/domain/trading/Trade"
import * as Schema from "effect/Schema"
import { parseShares, parseUsdc, shareCount, usdcDollars } from "../../../lib/amounts.ts"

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

/** What `text` in `unit` moves in the trade's own unit: USDC for a buy, shares for a sell; `null` when it can't say. */
export const amountOf = (text: string, unit: TradeUnit, funds: Pick<TradeFunds, "side" | "price">): bigint | null => {
  const typed = unit === "usd" ? parseUsdc(text) : parseShares(text)
  if (typed === null || funds.price === null) return null
  if (funds.side === "buy") return unit === "usd" ? typed : valueOf(Shares.make(typed), funds.price)
  return unit === "shares" ? typed : sharesFor(Usdc.make(typed), funds.price)
}

/** What's wrong with `amount` against what there is, or `null`. */
export const amountProblem = (amount: bigint | null, funds: TradeFunds): AmountProblem | null => {
  if (amount === null) return null
  if (amount > (funds.side === "buy" ? funds.cash : funds.held)) return "overAvailable"
  if (funds.side === "buy" && amount > BigInt(0) && amount < MINIMUM_BUY) return "belowMinimum"
  return null
}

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

/** The same amount said in `next`: dollars to the cent, shares to their decimals; unchanged without a price. */
export const textInUnit = (text: string, from: TradeUnit, next: TradeUnit, price: Price | null): string => {
  const typed = from === "usd" ? parseUsdc(text) : parseShares(text)
  if (typed === null || price === null || from === next) return text
  return next === "shares" ?
    String(shareCount(sharesFor(Usdc.make(typed), price))) :
    usdcDollars(valueOf(Shares.make(typed), price)).toFixed(2)
}
