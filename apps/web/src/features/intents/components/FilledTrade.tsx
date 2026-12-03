import type { TradeId } from "@bluechip/domain/Ids"
import { tradeCash } from "@bluechip/domain/trading/Trade"
import { TradeFill, TradeFillSkeleton } from "@bluechip/ui/bluechip/trade-receipt"
import { useAtomValue } from "@effect/atom-react/Hooks"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { tradeAtom } from "../../../atoms/intents.ts"
import { priceDollars, shareCount, usdcDollars } from "../../../lib/amounts.ts"
import { explorerTxUrl } from "../../../lib/network.ts"

/**
 * What a filled trade actually moved, from its receipt: paid or got, shares and the price they make, and the
 * transaction on Base (`withTx`). Its frame while the receipt is read, so nothing shifts; nothing while it hasn't filled.
 */
export function FilledTrade(
  { id, withTx = false, className }: Readonly<{
    id: TradeId
    withTx?: boolean
    className?: string
  }>
) {
  const trade = useAtomValue(tradeAtom(id))
  if (AsyncResult.isInitial(trade)) {
    return <TradeFillSkeleton withTx={withTx} {...(className === undefined ? {} : { className })} />
  }
  if (!AsyncResult.isSuccess(trade) || trade.value.status !== "filled") return null
  const { price, shares, side, txHash } = trade.value

  return (
    <TradeFill
      side={side}
      total={usdcDollars(tradeCash(trade.value))}
      shares={shareCount(shares)}
      price={priceDollars(price)}
      {...(withTx && txHash !== null ? { txUrl: explorerTxUrl(txHash) } : {})}
      {...(className === undefined ? {} : { className })}
    />
  )
}
