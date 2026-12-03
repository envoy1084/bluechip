import type { Card } from "@bluechip/domain/assistant/Card"
import { useChatScrollElement } from "@bluechip/ui/bluechip/chat-conversation"
import type { ChatInternalLink } from "@bluechip/ui/bluechip/chat-markdown"
import { ChatMessage } from "@bluechip/ui/bluechip/chat-message"
import { ToolCallRow } from "@bluechip/ui/bluechip/tool-call-row"
import { useNavigate } from "@tanstack/react-router"
import { useVirtualizer } from "@tanstack/react-virtual"
import { useLayoutEffect, useRef, useState } from "react"
import { type ResultCard, resultCardsOf } from "../model/resultCards.ts"
import { type BluechipTurn, type Entry, shownCards } from "../model/thread.ts"
import { toolLabel } from "../model/toolLabel.ts"
import { CardView } from "./cards/CardView.tsx"
import type { CardViews } from "./cards/CardViews.ts"
import { RateAnswer } from "./RateAnswer.tsx"
import { ResultCardView } from "./results/ResultCardView.tsx"

// A turn's result cards decode its tools' results; turns are replaced, never changed, so each is decoded once (while a
// reply streams, only the turn it adds to).
const decoded = new WeakMap<BluechipTurn, ReadonlyArray<ResultCard>>()

const resultsOf = (turn: BluechipTurn): ReadonlyArray<ResultCard> => {
  const known = decoded.get(turn)
  if (known !== undefined) return known
  const results = resultCardsOf(turn)
  decoded.set(turn, results)
  return results
}

/** A link in an answer to one of bluechip's pages (a help article, an agent), opened in place by the router. */
function RouterLink({ href, className, children }: Parameters<ChatInternalLink>[0]) {
  const navigate = useNavigate()
  return (
    <a
      href={href}
      className={className}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
        event.preventDefault()
        void navigate({ href })
      }}
    >
      {children}
    </a>
  )
}

const routerLink: ChatInternalLink = (link) => <RouterLink {...link} />

/**
 * The conversation: your messages on the right; bluechip's turns on the left with what it checked (tool rows), what
 * the reads found (result cards) and the cards that came with it, then its answer as it streams in under them. A long
 * conversation renders only the messages near the screen; the log still follows a streaming answer to the bottom.
 */
export function Thread(
  { conversationId, entries, onCard, onRetry, Trade, nameOf }: Readonly<
    {
      /** The conversation, for what a rating of one of its answers is about. */
      conversationId: string | null
      entries: ReadonlyArray<Entry>
      onCard: (card: Card) => void
      /** Offered on the last turn when it ended in an error. */
      onRetry: () => void
    } & CardViews
  >
) {
  const last = entries.at(-1)
  const scrollElement = useChatScrollElement()

  // Where the thread starts in the log: the virtualizer counts the log's scroll from there.
  const listRef = useRef<HTMLDivElement>(null)
  const [listTop, setListTop] = useState(0)
  useLayoutEffect(() => {
    const list = listRef.current
    const log = scrollElement()
    if (list === null || log === null) return
    setListTop(list.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop)
  }, [scrollElement])

  // No React Compiler here, so the virtualizer's unmemoizable functions are fine.
  // oxlint-disable-next-line react/incompatible-library
  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: scrollElement,
    estimateSize: (index) => entries[index]?._tag === "You" ? 64 : 280,
    overscan: 4,
    scrollMargin: listTop,
    getItemKey: (index) => entries[index]!.id
  })
  const shown = virtualizer.getVirtualItems()
  const before = (shown[0]?.start ?? listTop) - listTop
  const after = virtualizer.getTotalSize() - ((shown.at(-1)?.end ?? listTop) - listTop)

  return (
    <div ref={listRef}>
      {before > 0 ? <div aria-hidden style={{ height: before }} /> : null}
      {shown.map((item) => {
        const entry = entries[item.index]!
        return (
          <div
            key={item.key}
            data-index={item.index}
            ref={virtualizer.measureElement}
            className={item.index === entries.length - 1 ? undefined : "pb-5"}
          >
            {entry._tag === "You" ?
              <ChatMessage from="you" text={entry.text} /> :
              (
                <BluechipEntry
                  conversationId={conversationId}
                  turn={entry}
                  last={entry === last}
                  onCard={onCard}
                  onRetry={onRetry}
                  Trade={Trade}
                  nameOf={nameOf}
                />
              )}
          </div>
        )
      })}
      {after > 0 ? <div aria-hidden style={{ height: after }} /> : null}
    </div>
  )
}

/** One of bluechip's turns: its tool rows, result cards and cards, then its answer. */
function BluechipEntry(
  { conversationId, turn, last, onCard, onRetry, Trade, nameOf }: Readonly<
    {
      conversationId: string | null
      turn: BluechipTurn
      last: boolean
      onCard: (card: Card) => void
      onRetry: () => void
    } & CardViews
  >
) {
  const results = resultsOf(turn)
  const cards = shownCards(turn)

  return (
    <ChatMessage
      from="bluechip"
      text={turn.text}
      status={turn.status}
      internalLink={routerLink}
      {...(turn.error === null ? {} : { error: turn.error })}
      {...(last && turn.status === "error" ? { onRetry } : {})}
      footer={turn.status === "done" && turn.text !== "" ?
        <RateAnswer conversationId={conversationId} turnId={turn.id} /> :
        undefined}
      toolCalls={turn.tools.length === 0 ? undefined : (
        <div className="flex flex-wrap gap-1.5">
          {turn.tools.map((row) => (
            <ToolCallRow
              key={row.id}
              state={row.state}
              label={toolLabel(row)}
              {...(row.summary === null ? {} : { result: row.summary })}
            />
          ))}
        </div>
      )}
      attachments={results.length === 0 && cards.length === 0 ? undefined : (
        <div className="grid gap-3">
          {results.map((result) => <ResultCardView key={result.id} card={result} nameOf={nameOf} />)}
          {cards.map(({ card, wave }) => (
            <CardView
              key={card.id}
              card={card}
              wave={wave}
              onCard={onCard}
              Trade={Trade}
              nameOf={nameOf}
            />
          ))}
        </div>
      )}
    />
  )
}
