/** Where the amount stands, as the trade box knows it. */
type AmountState =
  | { readonly _tag: "Empty"; readonly side: "buy" | "sell"; readonly symbol: string; readonly held: bigint }
  | { readonly _tag: "BelowMinimum" }
  | { readonly _tag: "OverAvailable"; readonly side: "buy" | "sell" }
  | { readonly _tag: "Quoting" }
  | { readonly _tag: "Quoted" }
  | { readonly _tag: "QuoteFailed" }

/**
 * The sentence under the trade box's field. A quote says nothing here: the order preview under it shows what you'd
 * get, and a failed one's alert says what went wrong.
 */
export const amountHint = (state: AmountState): string | null => {
  switch (state._tag) {
    case "Empty":
      if (state.side === "buy") return "Enter an amount. The smallest trade is $1."
      return state.held === BigInt(0) ? `You don't own any ${state.symbol} yet.` : "Enter how much to sell."
    case "BelowMinimum":
      return "The smallest trade is $1."
    case "OverAvailable":
      return state.side === "buy" ? "That's more than your cash." : "That's more than you have."
    case "Quoting":
      return "Getting a price…"
    case "Quoted":
    case "QuoteFailed":
      return null
  }
}
