import type { ActivityItem } from "@bluechip/domain/activity/Activity"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { type Trade, tradeCash } from "@bluechip/domain/trading/Trade"
import { shortAddress } from "@bluechip/ui/bluechip/address-chip"
import { CopyButton } from "@bluechip/ui/bluechip/copy-button"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { FairPriceCheck, OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from "@bluechip/ui/components/sheet"
import { formatDate, formatMoney, formatShares } from "@bluechip/ui/lib/format"
import { useAtomValue } from "@effect/atom-react/Hooks"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { type ReactNode, type RefObject, useRef, useState } from "react"
import { agentsAtom } from "../../../atoms/agents.ts"
import { useAddressNames } from "../../../hooks/useAddressNames.ts"
import { activityAt, activityStatus, activityTitle, fairPriceText } from "../../../lib/activityText.ts"
import { counterpartyOf } from "../../../lib/addressNames.ts"
import { priceDollars, shareCount, usdcDollars } from "../../../lib/amounts.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { explorerTxUrl } from "../../../lib/network.ts"
import { receiptWhen } from "../model/receipt.ts"

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

function Transaction({ txHash }: Readonly<{ txHash: string | null }>) {
  if (txHash === null) return <>Not on Base yet</>
  return (
    <a
      href={explorerTxUrl(txHash)}
      target="_blank"
      rel="noreferrer"
      className="font-mono text-blue hover:underline"
    >
      {txHash.slice(0, 6)}…{txHash.slice(-4)}
    </a>
  )
}

/** An address as its name when Base shows one, else shortened to its ends; whole in its tooltip, with a copy button. */
function Address({ address }: Readonly<{ address: string }>) {
  const name = useAddressNames([address])(address)
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1">
      {name === null ?
        <span title={address} className="font-mono">{shortAddress(address)}</span> :
        <EnsName name={name} address={address} />}
      <CopyButton text={address} what="the address" />
    </span>
  )
}

/**
 * Everything about one activity item: a filled trade's receipt and how it was routed, or its amounts, prices and the
 * check against Chainlink, status and transaction.
 */
export function ActivityDetails(
  { item, names, opener, routeOf, onClose }: Readonly<{
    item: ActivityItem | undefined
    names: ReadonlyMap<StockSymbol, string>
    /** How a filled trade was routed. */
    routeOf: (trade: Extract<ActivityItem, { _tag: "Trade" }>) => ReactNode
    /** The row that opened it, where focus goes back on close. */
    opener: RefObject<HTMLElement | null>
    onClose: () => void
  }>
) {
  const title = useRef<HTMLHeadingElement>(null)
  const agents = useAtomValue(agentsAtom)
  const [now] = useState(() => new Date())

  // A filled trade says who sent it and when under the title; its receipt below then holds only what moved.
  const filled = item?._tag === "Trade" && item.trade.status === "filled" ? item.trade : null
  const by = filled === null ?
    null :
    filled.agentId === null ?
    "You" :
    (AsyncResult.isSuccess(agents) ? agents.value.find((each) => each.id === filled.agentId)?.name : undefined) ??
      "An agent"

  return (
    <Sheet open={item !== undefined} onOpenChange={(open) => !open && onClose()}>
      <SheetContent initialFocus={title} finalFocus={opener} className="w-[min(520px,92vw)]">
        {item !== undefined && (
          <>
            <SheetHeader>
              <SheetTitle ref={title} tabIndex={-1} className="outline-none">{activityTitle(item, names)}</SheetTitle>
              <SheetDescription>
                {filled === null ?
                  formatDate(DateTime.toDateUtc(activityAt(item)), { timeZone: localTimeZone() }) :
                  `${by}, ${
                    lowerFirst(
                      receiptWhen(DateTime.toDateUtc(filled.settledAt ?? filled.createdAt), now, localTimeZone())
                    )
                  }`}
              </SheetDescription>
            </SheetHeader>
            <SheetBody className="grid content-start gap-4">
              {item._tag === "Trade" ?
                (
                  <>
                    <TradeRows item={item} names={names} />
                    {filled === null ? null : routeOf(item)}
                  </>
                ) :
                (
                  <OrderPreview>
                    <OrderPreviewRow label="Type">
                      {item.transfer.kind === "deposit" ? "Deposit" : "Withdrawal"}
                    </OrderPreviewRow>
                    <OrderPreviewRow label="Amount">
                      {item.transfer.asset === "USDC" ?
                        `${formatMoney(usdcDollars(item.transfer.amount))} USDC` :
                        `${formatShares(shareCount(item.transfer.amount))} ${item.transfer.asset}`}
                    </OrderPreviewRow>
                    <OrderPreviewRow
                      label={item.transfer.kind === "deposit" ? "From" : "To"}
                      className="[&>dd]:min-w-0"
                    >
                      <Address address={counterpartyOf(item.transfer)} />
                    </OrderPreviewRow>
                    <OrderPreviewRow label="Status">{activityStatus(item).label}</OrderPreviewRow>
                    <OrderPreviewRow label="Transaction">
                      <Transaction txHash={item.transfer.txHash} />
                    </OrderPreviewRow>
                  </OrderPreview>
                )}
            </SheetBody>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}

function PriceCheckRows({ trade }: Readonly<{ trade: Trade }>) {
  return (
    <>
      <OrderPreviewRow label="Chainlink price">
        {formatMoney(priceDollars(trade.reference))}
        {trade.referenceStatus === "paused" ? " (paused)" : ""}
      </OrderPreviewRow>
      <OrderPreviewRow label="Fair price check">
        <FairPriceCheck>{fairPriceText(trade.gapBps)}</FairPriceCheck>
      </OrderPreviewRow>
    </>
  )
}

function TradeRows(
  { item, names }: Readonly<{ item: Extract<ActivityItem, { _tag: "Trade" }>; names: ReadonlyMap<StockSymbol, string> }>
) {
  const { trade } = item
  const buying = trade.side === "buy"

  return (
    <OrderPreview>
      <OrderPreviewRow label={buying ? "Bought" : "Sold"}>
        <TickerChip symbol={trade.symbol} size="sm" />
        {names.get(trade.symbol) ?? trade.symbol}
      </OrderPreviewRow>
      <OrderPreviewRow label={buying ? "You paid" : "You got"}>
        {formatMoney(usdcDollars(tradeCash(trade)))}
        {trade.status === "filled" ? "" : " (quoted)"}
      </OrderPreviewRow>
      <OrderPreviewRow label="Shares">{formatShares(shareCount(trade.shares))}</OrderPreviewRow>
      <OrderPreviewRow label="Price">{formatMoney(priceDollars(trade.price))} a share</OrderPreviewRow>
      <PriceCheckRows trade={trade} />
      <OrderPreviewRow label="Status">{activityStatus(item).label}</OrderPreviewRow>
      <OrderPreviewRow label="Transaction">
        <Transaction txHash={trade.txHash} />
      </OrderPreviewRow>
    </OrderPreview>
  )
}
