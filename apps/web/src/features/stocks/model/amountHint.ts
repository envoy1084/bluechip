import { amountProblemText } from "../../../lib/tradeAmount.ts"

/** Where the amount stands, as the trade box knows it. */
type AmountState =
  | { readonly _tag: "Empty"; readonly side: "buy" | "sell"; readonly symbol: string; readonly held: bigint }
  | { readonly _tag: "BelowMinimum" }
  | { readonly _tag: "OverAvailable"; readonly side: "buy" | "sell" }
  | { readonly _tag: "Quoting" }
  | { readonly _tag: "Quoted" }
  | { readonly _tag: "QuoteFailed" }

/**
 * The sentence under the trade box's field, only when the amount can't trade: too small, more than you have, or a sale
 * of a stock you don't own. Anything else says nothing here: the order preview shows what you'd get, and a failed
 * quote's alert says what went wrong.
 */
export const amountHint = (state: AmountState): string | null => {
  switch (state._tag) {
    case "Empty":
      return state.side === "sell" && state.held === BigInt(0) ? `You don't own any ${state.symbol} yet.` : null
    case "BelowMinimum":
      return amountProblemText("belowMinimum", "buy")
    case "OverAvailable":
      return amountProblemText("overAvailable", state.side)
    case "Quoting":
    case "Quoted":
    case "QuoteFailed":
      return null
  }
}
