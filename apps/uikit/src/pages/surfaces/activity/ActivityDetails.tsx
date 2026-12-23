// Everything about one item of activity (`features/activity/components/ActivityDetails.tsx`): a trade's amounts,
// prices and the check against Chainlink, or a transfer's address, with its status and transaction.
import { shortAddress } from "@bluechip/ui/bluechip/address-chip"
import { CopyButton } from "@bluechip/ui/bluechip/copy-button"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { FairPriceCheck, OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { RouteBreakdown } from "@bluechip/ui/bluechip/route-breakdown"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from "@bluechip/ui/components/sheet"
import { formatDate } from "@bluechip/ui/lib/format"
import type { ExampleActivity } from "./examples.ts"

function Transaction({ txHash }: { readonly txHash: string | null | undefined }) {
  if (txHash == null) return <>Not on Base yet</>
  return (
    <a href="#activity-details" className="font-mono text-blue hover:underline">
      {txHash.slice(0, 6)}…{txHash.slice(-4)}
    </a>
  )
}

/** An address as its name when Base shows one, else shortened to its ends; whole in its tooltip, with a copy button. */
function Address({ address, name }: { readonly address: string; readonly name: string | undefined }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1">
      {name === undefined ?
        <span title={address} className="font-mono">{shortAddress(address)}</span> :
        <EnsName name={name} address={address} />}
      <CopyButton text={address} what="the address" />
    </span>
  )
}

/** The sheet's facts: a trade's rows (with its route once filled), or a transfer's. */
export function ActivityFacts({ item }: { readonly item: ExampleActivity }) {
  if (item.transfer !== undefined) {
    const { transfer } = item
    return (
      <OrderPreview>
        <OrderPreviewRow label="Type">{transfer.type}</OrderPreviewRow>
        <OrderPreviewRow label="Amount">{transfer.amount}</OrderPreviewRow>
        <OrderPreviewRow label={transfer.type === "Deposit" ? "From" : "To"} className="[&>dd]:min-w-0">
          <Address address={transfer.address} name={transfer.name} />
        </OrderPreviewRow>
        <OrderPreviewRow label="Status">{item.status.label}</OrderPreviewRow>
        <OrderPreviewRow label="Transaction">
          <Transaction txHash={transfer.txHash} />
        </OrderPreviewRow>
      </OrderPreview>
    )
  }

  const { trade } = item
  if (trade === undefined || item.lead._tag !== "stock") return null
  const buying = trade.side === "buy"
  return (
    <>
      <OrderPreview>
        <OrderPreviewRow label={buying ? "Bought" : "Sold"}>
          <TickerChip symbol={item.lead.symbol} size="sm" />
          {trade.name}
        </OrderPreviewRow>
        <OrderPreviewRow label={buying ? "You paid" : "You got"}>
          {trade.paid}
          {trade.filled ? "" : " (quoted)"}
        </OrderPreviewRow>
        <OrderPreviewRow label="Shares">{trade.shares}</OrderPreviewRow>
        <OrderPreviewRow label="Price">{trade.price}</OrderPreviewRow>
        <OrderPreviewRow label="Chainlink price">
          {trade.chainlink}
          {trade.chainlinkPaused === true ? " (paused)" : ""}
        </OrderPreviewRow>
        <OrderPreviewRow label="Fair price check">
          <FairPriceCheck>{trade.fairPrice}</FairPriceCheck>
        </OrderPreviewRow>
        <OrderPreviewRow label="Status">{item.status.label}</OrderPreviewRow>
        <OrderPreviewRow label="Transaction">
          <Transaction txHash={item.txHash} />
        </OrderPreviewRow>
      </OrderPreview>
      {trade.route === undefined ? null : <RouteBreakdown {...trade.route} />}
    </>
  )
}

/** Under the title: a filled trade says who sent it and when; anything else, its date and time. */
export const detailsLine = (item: ExampleActivity): string =>
  item.trade?.filled !== true ?
    formatDate(item.at) :
    `${item.who?._tag === "agent" ? item.who.name : "You"}, ${
      item.day === "Today" ? "today" : item.day === "Yesterday" ? "yesterday" : `on ${item.day.slice(4)}`
    } at ${item.time}`

/** The details as a real sheet from the right, opened by pressing an item. */
export function ActivityDetailsSheet(
  { item, onClose }: { readonly item: ExampleActivity | undefined; readonly onClose: () => void }
) {
  return (
    <Sheet open={item !== undefined} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-[min(520px,92vw)]">
        {item === undefined ? null : (
          <>
            <SheetHeader>
              <SheetTitle>{item.title}</SheetTitle>
              <SheetDescription>{detailsLine(item)}</SheetDescription>
            </SheetHeader>
            <SheetBody className="grid content-start gap-4">
              <ActivityFacts item={item} />
            </SheetBody>
          </>
        )}
      </SheetContent>
    </Sheet>
  )
}
