import {
  InsufficientCash,
  InsufficientShares,
  LimitReached,
  Paused,
  PriceCheckFailed,
  QuoteUnavailable,
  Unavailable
} from "@bluechip/domain/Errors"
import { formatMoney, formatShareCount } from "@bluechip/ui/lib/format"
import { bpsPercent, shareCount, usdcDollars } from "./amounts.ts"
import { type ConfirmProblem, confirmProblem } from "./confirmProblem.ts"
import { limitProblem } from "./limitWords.ts"
import { passkeyProblem } from "./passkeyProblem.ts"
import { switchedReason } from "./switchWords.ts"
import { nothingDone, type TradeSide } from "./tradeOutcome.ts"
import { unavailableProblem } from "./unavailableProblem.ts"

// The trade's own refusals, in words (`null` for any other error): nothing moved in any of these.
const tradeRefusal = (error: unknown, side: TradeSide): string | null => {
  const nothing = nothingDone(side)
  if (error instanceof InsufficientCash) return `You have ${formatMoney(usdcDollars(error.available))} in cash.`
  if (error instanceof InsufficientShares) return `You have ${formatShareCount(shareCount(error.available))} to sell.`
  if (error instanceof QuoteUnavailable) {
    return error.reason === "belowMinimum" ?
      `The smallest trade is $1. ${nothing}` :
      `We couldn't get a price from the pool. ${nothing}`
  }
  if (error instanceof PriceCheckFailed) {
    return error.reason === "stale" ?
      `Chainlink's price isn't updating, so there's nothing to check the trade against. ${nothing}` :
      `The pool's price is ${bpsPercent(error.gapBps).toFixed(2)}% off Chainlink's, more than the ${
        bpsPercent(error.limitBps)
      }% allowed. ${nothing}`
  }
  if (error instanceof Unavailable) return unavailableProblem(error)
  if (error instanceof LimitReached) return limitProblem(error)
  if (error instanceof Paused) return `${switchedReason({ _tag: "Switched", reason: error.reason })} ${nothing}`
  return null
}

/** Why a trade didn't start, before Face ID signed anything, in words: nothing moved in any of these. */
export const tradeProblem = (error: unknown, side: TradeSide): string =>
  tradeRefusal(error, side) ?? passkeyProblem(error, nothingDone(side)).text

/**
 * Why a trade's Face ID and sending didn't finish: nothing was sent when Face ID was closed or the server refused it,
 * and the outcome isn't known yet when no answer came after Face ID.
 */
export const tradeConfirmProblem = (error: unknown, side: TradeSide): ConfirmProblem =>
  confirmProblem(error, {
    what: "The trade",
    nothing: nothingDone(side),
    known: (refused) => tradeRefusal(refused, side)
  })
