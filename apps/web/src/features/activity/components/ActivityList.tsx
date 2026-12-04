import type { ActivityItem } from "@bluechip/domain/activity/Activity"
import type { AgentId } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { cn } from "@bluechip/ui/lib/cn"
import { useWindowVirtualizer } from "@tanstack/react-virtual"
import * as Array from "effect/Array"
import type { ReactNode } from "react"
import { useAddressNames } from "../../../hooks/useAddressNames.ts"
import { usePageTop } from "../../../hooks/usePageTop.ts"
import { counterpartyOf } from "../../../lib/addressNames.ts"
import { dayHeading } from "../../../lib/localTime.ts"
import { type ActivityEntry as Entry, entryAt, entryId } from "../model/activityEntries.ts"
import { ActivityEntry } from "./ActivityEntry.tsx"
import { UnsentEntry } from "./UnsentEntry.tsx"

type Line =
  | { readonly _tag: "Day"; readonly day: string }
  | { readonly _tag: "Entry"; readonly entry: Entry }

/**
 * The entries by day, each day under its heading, rendering only the lines near the screen (the window scrolls, so
 * the page keeps its own scroll); `footer` follows the last line (older pages, Show older activity).
 */
export function ActivityList(
  { entries, now, names, agentName, onOpen, footer }: Readonly<{
    entries: ReadonlyArray<Entry>
    now: Date
    names: ReadonlyMap<StockSymbol, string>
    agentName: (id: AgentId) => string | undefined
    onOpen: (item: ActivityItem, row: HTMLElement) => void
    footer: ReactNode
  }>
) {
  const days = Array.groupBy(entries, (entry) => dayHeading(entryAt(entry), now))
  const lines = Object.entries(days).flatMap(([day, dayEntries]): Array<Line> => [
    { _tag: "Day", day },
    ...dayEntries.map((entry): Line => ({ _tag: "Entry", entry }))
  ])

  const [listRef, listTop] = usePageTop<HTMLDivElement>()

  // No React Compiler here, so the virtualizer's unmemoizable functions are fine.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useWindowVirtualizer({
    count: lines.length,
    estimateSize: (index) => lines[index]?._tag === "Day" ? 33 : 96,
    overscan: 8,
    scrollMargin: listTop,
    getItemKey: (index) => {
      const line = lines[index]!
      return line._tag === "Day" ? `day-${line.day}` : entryId(line.entry)
    }
  })
  const shown = virtualizer.getVirtualItems()
  const before = (shown[0]?.start ?? listTop) - listTop
  const after = virtualizer.getTotalSize() - ((shown.at(-1)?.end ?? listTop) - listTop)
  const nameOf = (symbol: StockSymbol) => names.get(symbol) ?? symbol
  // Every transfer's counterparty in the loaded pages, named in one lookup.
  const addressName = useAddressNames(
    entries.flatMap((entry) =>
      entry._tag === "Item" && entry.item._tag === "Withdrawal" ? [counterpartyOf(entry.item.transfer)] : []
    )
  )

  return (
    <div ref={listRef} className="overflow-hidden rounded-lg bg-white shadow-e2">
      <div>
        {before > 0 ? <div aria-hidden style={{ height: before }} /> : null}
        {shown.map((virtual) => {
          const line = lines[virtual.index]!
          return (
            <div
              key={virtual.key}
              data-index={virtual.index}
              ref={virtualizer.measureElement}
              // Each row is alone in its list here, so the line between rows of a day is drawn around it.
              className={cn(lines[virtual.index + 1]?._tag === "Entry" && "border-b border-g-100")}
            >
              {line._tag === "Day" ?
                (
                  <h2 className="border-b border-g-100 bg-g-50/70 px-5 py-2 text-caption font-semibold text-g-500">
                    {line.day}
                  </h2>
                ) :
                line.entry._tag === "Item" ?
                (
                  <ul>
                    <ActivityEntry
                      item={line.entry.item}
                      names={names}
                      agentName={agentName}
                      addressName={addressName}
                      onOpen={(row) => onOpen((line.entry as Extract<Entry, { _tag: "Item" }>).item, row)}
                    />
                  </ul>
                ) :
                (
                  <ul>
                    <UnsentEntry intent={line.entry.intent} nameOf={nameOf} agentName={agentName} now={now} />
                  </ul>
                )}
            </div>
          )
        })}
        {after > 0 ? <div aria-hidden style={{ height: after }} /> : null}
      </div>
      {footer}
    </div>
  )
}
