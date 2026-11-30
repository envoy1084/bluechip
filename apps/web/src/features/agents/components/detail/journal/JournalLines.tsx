import type { AgentId, AutomationId, IntentId } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { IllustrationTile } from "@bluechip/ui/bluechip/illustration-tile"
import type { ComponentType } from "react"
import { NOTE_ILLUSTRATION } from "../../../model/journalText.ts"
import type { JournalLine } from "../../../model/journalTimeline.ts"
import { JudgmentLine } from "./lines/JudgmentLine.tsx"
import { Line } from "./lines/LineFrame.tsx"
import { RulesLine } from "./lines/RulesLine.tsx"
import { type AutomationTrigger, RunLine } from "./lines/RunLine.tsx"
import { TradeLine } from "./lines/TradeLine.tsx"

/** A trade's full row, from the intents feature: the route passes it in. */
export type TradeById = ComponentType<{ intentId: IntentId; nameOf: (symbol: StockSymbol) => string }>

/**
 * One line of the history, drawn for what it tells: a trade (its full row, when `Trade` is given), a run, a judgment,
 * its rules, or a note as written.
 */
export function JournalLineRow(
  { line, agentId, nameOf, triggerOf, Trade }: Readonly<{
    line: JournalLine
    agentId: AgentId
    nameOf: (symbol: StockSymbol) => string
    triggerOf: (id: AutomationId) => AutomationTrigger | undefined
    Trade?: TradeById | undefined
  }>
) {
  if (line._tag === "Rules") return <RulesLine moment={line} agentId={agentId} nameOf={nameOf} />

  const { entry, story } = line
  // Any trade with its id is drawn whole, whatever its sentence (a switch's doesn't read as a buy or a sale).
  if (Trade !== undefined && entry.kind === "intent" && entry.refs.intentId !== undefined) {
    return <Trade intentId={entry.refs.intentId} nameOf={nameOf} />
  }
  switch (story._tag) {
    case "Trade":
      return <TradeLine entry={entry} story={story} />
    case "Run":
      return (
        <RunLine
          entry={entry}
          story={story}
          judgments={line.judgments}
          trigger={entry.refs.automationId === undefined ? undefined : triggerOf(entry.refs.automationId)}
        />
      )
    case "Judgment":
      return <JudgmentLine entry={entry} story={story} />
    case "Note":
      return <Line lead={<IllustrationTile name={NOTE_ILLUSTRATION[entry.kind]} />} title={story.text} at={entry.at} />
  }
}
