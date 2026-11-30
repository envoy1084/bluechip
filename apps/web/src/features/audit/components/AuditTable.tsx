import type { AuditEntry } from "@bluechip/domain/audit/Audit"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { useWindowVirtualizer } from "@tanstack/react-virtual"
import * as Array from "effect/Array"
import { type ReactNode, useLayoutEffect, useRef, useState } from "react"
import type { AgentNames } from "../../../lib/auditText.ts"
import { dayHeading } from "../../../lib/localTime.ts"
import { AuditRow } from "./AuditRow.tsx"

const headClassName =
  "sticky top-[60px] z-2 border-y border-g-100 bg-g-50/95 py-2 text-left text-caption font-semibold text-g-500 backdrop-blur-sm"

/** Rows of placeholders while a page loads. */
export function AuditSkeleton({ rows = 6 }: Readonly<{ rows?: number }>) {
  return (
    <div aria-busy className="grid">
      {Array.makeBy(rows, (row) => (
        <div
          key={row}
          className="grid grid-cols-[minmax(0,1fr)] items-center gap-4 border-b border-g-100 px-4 py-3 last:border-b-0 md:grid-cols-[80px_140px_minmax(0,1fr)_150px]"
        >
          <SkeletonBlock className="h-3.5 w-14 max-md:hidden" />
          <SkeletonBlock className="h-3.5 w-24 max-md:hidden" />
          <span className="flex items-center gap-3">
            <SkeletonBlock className="size-7 rounded-[8px]" />
            <SkeletonBlock className="h-3.5 w-3/5" />
          </span>
          <SkeletonBlock className="h-3.5 w-20 max-md:hidden" />
        </div>
      ))}
    </div>
  )
}

/** A page that didn't load, with a way to ask again. */
export function AuditProblem({ what, onRetry }: Readonly<{ what: string; onRetry: () => void }>) {
  return <LoadProblem what={what} onRetry={onRetry} size="sm" />
}

/** A line of the log: a day's heading with its count, or one entry. */
type Line =
  | { readonly _tag: "Day"; readonly day: string; readonly count: number }
  | { readonly _tag: "Entry"; readonly entry: AuditEntry }

/**
 * The log as a table under a sticky header, its entries under their day's heading with the day's count, then what
 * follows them (the next page loading, or the way to load it). Only the lines near the screen render: spacer rows
 * stand in for the rest, so a long log scrolls as lightly as a short one.
 */
export function AuditTable(
  { entries, agentName, now, timeZone, footer }: Readonly<{
    entries: ReadonlyArray<AuditEntry>
    agentName: AgentNames
    now: Date
    timeZone: string
    footer: ReactNode
  }>
) {
  const lines: ReadonlyArray<Line> = Object.entries(
    Array.groupBy(entries, (entry) => dayHeading(entry.at, now, timeZone))
  ).flatMap(([day, dayEntries]): Array<Line> => [
    { _tag: "Day", day, count: dayEntries.length },
    ...dayEntries.map((entry): Line => ({ _tag: "Entry", entry }))
  ])

  // Where the table starts on the page: the virtualizer counts the window's scroll from there.
  const tableRef = useRef<HTMLTableElement>(null)
  const [tableTop, setTableTop] = useState(0)
  useLayoutEffect(() => {
    if (tableRef.current !== null) setTableTop(tableRef.current.getBoundingClientRect().top + window.scrollY)
  }, [entries])

  // No React Compiler here, so the virtualizer's unmemoizable functions are fine.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useWindowVirtualizer({
    count: lines.length,
    estimateSize: (index) => lines[index]?._tag === "Day" ? 44 : 57,
    overscan: 12,
    scrollMargin: tableTop,
    getItemKey: (index) => {
      const line = lines[index]!
      return line._tag === "Day" ? `day-${line.day}` : line.entry.id
    }
  })
  const shown = virtualizer.getVirtualItems()
  const before = (shown[0]?.start ?? tableTop) - tableTop
  const after = virtualizer.getTotalSize() - ((shown.at(-1)?.end ?? tableTop) - tableTop)

  return (
    <div className="rounded-lg bg-white shadow-e2">
      <table ref={tableRef} className="w-full border-separate border-spacing-0 text-body-sm">
        <caption className="sr-only">Audit log</caption>
        <thead className="max-md:hidden">
          <tr>
            <th scope="col" className={`${headClassName} rounded-tl-lg pr-2 pl-4`}>When</th>
            <th scope="col" className={`${headClassName} px-2`}>Who</th>
            <th scope="col" className={`${headClassName} px-2`}>What happened</th>
            <th scope="col" className={`${headClassName} px-2`}>About</th>
            <th scope="col" className={`${headClassName} rounded-tr-lg pr-3`}>
              <span className="sr-only">Details</span>
            </th>
          </tr>
        </thead>
        {before > 0 ?
          (
            <tbody aria-hidden>
              <tr style={{ height: before }} />
            </tbody>
          ) :
          null}
        {shown.map((item) => {
          const line = lines[item.index]!
          return (
            <tbody key={item.key} data-index={item.index} ref={virtualizer.measureElement}>
              {line._tag === "Day" ?
                (
                  <tr>
                    <th
                      scope="colgroup"
                      colSpan={5}
                      className="border-b border-g-100 bg-white px-4 pt-4 pb-1.5 text-left text-caption font-semibold tracking-[0.02em] text-g-500 uppercase"
                    >
                      <span className="flex items-baseline justify-between gap-3">
                        {line.day}
                        <span className="font-medium tracking-normal normal-case text-g-400 tabular-nums">
                          {line.count} {line.count === 1 ? "entry" : "entries"}
                        </span>
                      </span>
                    </th>
                  </tr>
                ) :
                <AuditRow entry={line.entry} agentName={agentName} now={now} timeZone={timeZone} />}
            </tbody>
          )
        })}
        {after > 0 ?
          (
            <tbody aria-hidden>
              <tr style={{ height: after }} />
            </tbody>
          ) :
          null}
      </table>
      {footer}
    </div>
  )
}
