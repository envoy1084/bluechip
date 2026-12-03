import type { AgentId } from "@bluechip/domain/Ids"
import type { Intent } from "@bluechip/domain/intents/Intent"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { WaitingNote } from "@bluechip/ui/bluechip/waiting-note"
import { ButtonLink } from "@bluechip/ui/components/button"
import { formatTime } from "@bluechip/ui/lib/format"
import { Link } from "@tanstack/react-router"
import * as DateTime from "effect/DateTime"
import type { ReactNode } from "react"
import { TradeRow } from "../../../components/TradeRow.tsx"
import { WhoChip } from "../../../components/WhoChip.tsx"
import { decisionNote } from "../../../lib/decisionNote.ts"
import { INTENT_STATUS } from "../../../lib/intentStatus.ts"
import { localTimeZone } from "../../../lib/localTime.ts"
import { unsentText } from "../model/activityEntries.ts"

/**
 * A trade that hasn't gone out, on the shared trade row: the trade, waiting or blocked, who asked; then why it waits
 * and when it tries again, the plan's limit that stopped it and when it resets, or the rule or switch that blocked it;
 * then what you can do about it (`action`: cancel it, or review it for your approval), where the page offers one.
 */
export function UnsentEntry(
  { intent, nameOf, agentName, now, action }: Readonly<{
    intent: Intent
    action?: ReactNode
    nameOf: (symbol: StockSymbol) => string
    agentName: (id: AgentId) => string | undefined
    now: Date
  }>
) {
  const at = DateTime.toDateUtc(intent.createdAt)
  const { detail, title } = unsentText(intent, nameOf)
  const note = intent.decision === null ? null : decisionNote(intent.decision, now)

  return (
    <TradeRow
      lead={<TickerChip aria-hidden symbol={intent.leg.symbol} size="md" className="mt-0.5 self-start" />}
      title={title}
      status={INTENT_STATUS[intent.status]}
      time={{ at, text: formatTime(at, { timeZone: localTimeZone() }) }}
    >
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
        <WhoChip
          who={intent.agentId === null ?
            { _tag: "source", source: "owner" } :
            { _tag: "agent", id: intent.agentId, name: agentName(intent.agentId) }}
        />
        {detail === null ? null : <span className="min-w-0">{detail}</span>}
      </span>

      {note?._tag === "Waiting" ?
        (
          <WaitingNote
            reason={note.reason}
            retryAt={note.retryAt}
            {...(note.detail === undefined ? {} : { detail: note.detail })}
          />
        ) :
        note?._tag === "Limited" ?
        (
          <LimitNotice
            title={note.title}
            {...(note.resetsAt === undefined ? {} : { resetsAt: note.resetsAt })}
            {...(note.lift === undefined ? {} : { lift: note.lift })}
            action={
              <ButtonLink variant="secondary" size="sm" render={<Link to="/settings/plan" />}>
                See your plan
              </ButtonLink>
            }
          >
            {note.text}
          </LimitNotice>
        ) :
        null}

      {action === undefined || action === null ? null : <span className="mt-1">{action}</span>}
    </TradeRow>
  )
}
