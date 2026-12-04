// How an activity item reads wherever it's listed: its title, the line under it and its status as a pill. A trade reads
// by where it is ("Buying", "Bought", or the buy that didn't go through), a transfer by which way the money went.
import type { ActivityItem } from "@bluechip/domain/activity/Activity"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { tradeCash } from "@bluechip/domain/trading/Trade"
import { shortAddress } from "@bluechip/ui/bluechip/address-chip"
import { formatMoney, formatShareCount } from "@bluechip/ui/lib/format"
import type * as DateTime from "effect/DateTime"
import { counterpartyOf } from "./addressNames.ts"
import { priceDollars, shareCount, usdcDollars } from "./amounts.ts"
import { INTENT_STATUS, type StatusWords } from "./intentStatus.ts"
import { nothingMoved } from "./tradeOutcome.ts"

type Transfer = Extract<ActivityItem, { _tag: "Withdrawal" }>["transfer"]

/** When an item happened. */
export const activityAt = (item: ActivityItem): DateTime.Utc =>
  item._tag === "Trade" ? item.trade.createdAt : item.transfer.createdAt

/** An item's id, unique across trades and transfers. */
export const activityId = (item: ActivityItem): string => item._tag === "Trade" ? item.trade.id : item.transfer.id

/** What moved in a transfer: dollars of cash, or shares of a stock. */
const transferAmount = (transfer: Transfer, names: ReadonlyMap<StockSymbol, string>): string =>
  transfer.asset === "USDC" ?
    formatMoney(usdcDollars(transfer.amount)) :
    `${formatShareCount(shareCount(transfer.amount))} of ${names.get(transfer.asset) ?? transfer.asset}`

/**
 * What happened, as the item's title: "Bought $92.95 of Apple", "Buying $92.95 of Apple" on its way, "Buy $92.95 of
 * Apple" when it didn't go through; "Added $500.00", "Withdrew $15.00", or the "Withdrawal of $15.00" that failed.
 */
export const activityTitle = (item: ActivityItem, names: ReadonlyMap<StockSymbol, string>): string => {
  if (item._tag === "Withdrawal") {
    const { kind, status } = item.transfer
    const amount = transferAmount(item.transfer, names)
    if (kind === "deposit") return status === "failed" ? `Deposit of ${amount}` : `Added ${amount}`
    // A pending withdrawal already left your cash; its pill says it's on its way.
    return status === "failed" ? `Withdrawal of ${amount}` : `Withdrew ${amount}`
  }

  const { side, status, symbol } = item.trade
  const what = `${formatMoney(usdcDollars(tradeCash(item.trade)))} of ${names.get(symbol) ?? symbol}`
  const buying = side === "buy"
  if (status === "filled") return `${buying ? "Bought" : "Sold"} ${what}`
  if (status === "failed") return `${buying ? "Buy" : "Sell"} ${what}`
  return `${buying ? "Buying" : "Selling"} ${what}`
}

const noName = (): null => null

/**
 * The line under the title: a trade's shares and price (quoted until it fills) or that nothing moved, a transfer's
 * counterparty on Base (its name when `nameOf` knows one, else its address shortened) or that the cash stayed put.
 */
export const activityDetail = (item: ActivityItem, nameOf: (address: string) => string | null = noName): string => {
  if (item._tag === "Withdrawal") {
    const { kind, status } = item.transfer
    if (status === "failed") return kind === "deposit" ? "Nothing arrived." : "Your cash is where it was."
    const address = counterpartyOf(item.transfer)
    const who = nameOf(address) ?? shortAddress(address)
    return kind === "deposit" ? `From ${who} on Base` : `To ${who} on Base`
  }

  const { price, shares, side, status } = item.trade
  if (status === "failed") return nothingMoved(side)
  const detail = `${formatShareCount(shareCount(shares))} at ${formatMoney(priceDollars(price))}`
  return status === "filled" ? detail : `About ${detail}`
}

/** Where a deposit or withdrawal stands, as its pill. */
export const transferStatus = ({ kind, status }: Pick<Transfer, "kind" | "status">): StatusWords => {
  if (status === "failed") return { label: "Didn't go through", tone: "negative" }
  if (status === "pending") return { label: "On its way", tone: "pending" }
  return { label: kind === "deposit" ? "Arrived" : "Sent", tone: "positive" }
}

/** Where an item stands, as its pill: a trade in the words of its intent's status. */
export const activityStatus = (item: ActivityItem): StatusWords =>
  item._tag === "Trade" ? INTENT_STATUS[item.trade.status] : transferStatus(item.transfer)

/** What went wrong with an item that didn't go through, in a sentence; `null` for the rest. */
export const activityProblem = (item: ActivityItem): string | null => {
  if (item._tag === "Trade") return item.trade.status === "failed" ? "Base turned this trade down." : null
  if (item.transfer.status !== "failed") return null
  return item.transfer.kind === "deposit" ? "This deposit didn't land." : "Base turned this withdrawal down."
}

/**
 * How a fill's price compared with Chainlink's, said the same in a row and its details: "0.09% worse than Chainlink",
 * "0.12% better than Chainlink", or "Same as Chainlink" when they round to the same.
 */
export const fairPriceText = (gapBps: number): string => {
  const percent = Math.abs(gapBps / 100).toFixed(2)
  if (percent === "0.00") return "Same as Chainlink"
  return `${percent}% ${gapBps > 0 ? "worse" : "better"} than Chainlink`
}
