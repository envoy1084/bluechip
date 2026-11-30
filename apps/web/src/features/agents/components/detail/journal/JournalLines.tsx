import type { AgentId, AutomationId } from "@bluechip/domain/Ids"
import type { StockSymbol } from "@bluechip/domain/market/Market"
import { IllustrationTile } from "@bluechip/ui/bluechip/illustration-tile"
import { NOTE_ILLUSTRATION } from "../../../model/journalText.ts"
import type { JournalLine } from "../../../model/journalTimeline.ts"
import { JudgmentLine } from "./lines/JudgmentLine.tsx"
import { Line } from "./lines/LineFrame.tsx"
import { RulesLine } from "./lines/RulesLine.tsx"
import { type AutomationTrigger, RunLine } from "./lines/RunLine.tsx"
import { TradeLine } from "./lines/TradeLine.tsx"

/** One line of the journal, drawn for what it tells: a trade, a run, a judgment, its rules, or a note as written. */
export function JournalLineRow(
  { line, agentId, nameOf, triggerOf }: Readonly<{
    line: JournalLine
    agentId: AgentId
    nameOf: (symbol: StockSymbol) => string
    triggerOf: (id: AutomationId) => AutomationTrigger | undefined
  }>
) {
  if (line._tag === "Rules") return <RulesLine moment={line} agentId={agentId} nameOf={nameOf} />

  const { entry, story } = line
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
