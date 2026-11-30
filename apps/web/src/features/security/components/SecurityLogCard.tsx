import { IllustratedEmpty } from "@bluechip/ui/bluechip/illustrated-empty"
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { SecurityLogRow } from "@bluechip/ui/bluechip/security-log-row"
import { Button } from "@bluechip/ui/components/button"
import { SettingsSection } from "@bluechip/ui/layout/settings-section"
import { cn } from "@bluechip/ui/lib/cn"
import { useAtomRefresh, useAtomValue } from "@effect/atom-react/Hooks"
import { useWindowVirtualizer } from "@tanstack/react-virtual"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import { useLayoutEffect, useRef, useState } from "react"
import { agentsAtom } from "../../../atoms/agents.ts"
import { useNow } from "../../../hooks/useNow.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { securityLogPageAtom, securityLogPagesAtom } from "../atoms/security.ts"
import { securityLogRow } from "../model/securityLogText.ts"

const ROW_HEIGHT = 62

/**
 * The security log: every sign-in, passkey and recovery key change, recovery, and agent locked or removed, newest
 * first, older pages on asking. Only the rows near the screen render, so a long log scrolls as lightly as a short one.
 */
export function SecurityLogCard() {
  const [pageTokens, setPageTokens] = useState<ReadonlyArray<string>>([""])
  const pages = useAtomValue(securityLogPagesAtom(JSON.stringify(pageTokens)))
  const agents = useAtomValue(agentsAtom)
  const now = useNow(60_000)
  const timeZone = localTimeZone()

  const agentNames = new Map<string, string>(
    (AsyncResult.isSuccess(agents) ? agents.value : []).map((agent) => [agent.id, agent.name])
  )
  const agentName = (id: string) => agentNames.get(id)

  const loadedCount = pages.findIndex((page) => !AsyncResult.isSuccess(page))
  const loaded = (loadedCount === -1 ? pages : pages.slice(0, loadedCount)).flatMap((page) =>
    AsyncResult.isSuccess(page) ? [page.value] : []
  )
  const pendingToken = loadedCount === -1 ? undefined : pageTokens[loadedCount]
  const nextPageToken = pendingToken === undefined ? (loaded.at(-1)?.nextPageToken ?? null) : null
  const entries = loaded.flatMap((page) => page.items)

  // Where the list starts on the page: the virtualizer counts the window's scroll from there.
  const listRef = useRef<HTMLUListElement>(null)
  const [listTop, setListTop] = useState(0)
  useLayoutEffect(() => {
    if (listRef.current !== null) setListTop(listRef.current.getBoundingClientRect().top + window.scrollY)
  }, [entries.length])

  // No React Compiler here, so the virtualizer's unmemoizable functions are fine.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useWindowVirtualizer({
    count: entries.length,
    estimateSize: () => ROW_HEIGHT,
    overscan: 10,
    scrollMargin: listTop,
    getItemKey: (index) => entries[index]!.id
  })
  const shown = virtualizer.getVirtualItems()

  return (
    <SettingsSection
      title="Security log"
      illustration="notebook"
      description="Every sign-in, passkey change, recovery, and agent locked or removed, with where it came from."
    >
      {pendingToken === "" ?
        <PendingPage pageToken="" /> :
        entries.length === 0 ?
        (
          <IllustratedEmpty illustration="notebook" size={96} variant="plain" compact title="Nothing here yet">
            Sign-ins and changes to your passkeys and agents show here as they happen.
          </IllustratedEmpty>
        ) :
        (
          <ul
            ref={listRef}
            aria-label="Security log"
            className="relative"
            style={{ height: virtualizer.getTotalSize() }}
          >
            {shown.map((item) => (
              <li
                key={item.key}
                data-index={item.index}
                ref={virtualizer.measureElement}
                className={cn(
                  "absolute inset-x-0 top-0",
                  item.index < entries.length - 1 && "border-b border-g-100"
                )}
                style={{ transform: `translateY(${item.start - listTop}px)` }}
              >
                <SecurityLogRow {...securityLogRow(entries[item.index]!, agentName, now, timeZone)} />
              </li>
            ))}
          </ul>
        )}
      {pendingToken === undefined || pendingToken === "" ? null : <PendingPage pageToken={pendingToken} />}
      {nextPageToken === null ? null : (
        <div className="border-t border-g-100 py-3">
          <Button variant="ghost" size="sm" onClick={() => setPageTokens([...pageTokens, nextPageToken])}>
            Show older entries
          </Button>
        </div>
      )}
    </SettingsSection>
  )
}

/** A page still loading, or that didn't load, with the way to ask again. */
function PendingPage({ pageToken }: Readonly<{ pageToken: string }>) {
  const page = useAtomValue(securityLogPageAtom(pageToken))
  const refresh = useAtomRefresh(securityLogPageAtom(pageToken))
  if (AsyncResult.isFailure(page)) {
    return (
      <LoadProblem
        what={pageToken === "" ? "your security log" : "older entries"}
        onRetry={refresh}
        size="sm"
        className="my-3"
      />
    )
  }
  return (
    <div aria-busy>
      <SecurityLogRow state="loading" />
      <SecurityLogRow state="loading" />
      <SecurityLogRow state="loading" />
    </div>
  )
}
