import type { JournalEntry } from "@bluechip/domain/journal/Journal"
import { IllustrationTile } from "@bluechip/ui/bluechip/illustration-tile"
import { WhoChip } from "../../../../../../components/WhoChip.tsx"
import type { JournalStory } from "../../../../model/journalStory.ts"
import { judgmentAnswer } from "../../../../model/journalText.ts"
import { AutomationName, Line, Pill, Why } from "./LineFrame.tsx"

/** A judgment whose run isn't loaded yet, on its own line, naming its automation. */
export function JudgmentLine(
  { entry, story }: Readonly<{ entry: JournalEntry; story: Extract<JournalStory, { _tag: "Judgment" }> }>
) {
  return (
    <Line
      lead={<IllustrationTile name="scales" />}
      title={`Judged “${story.headline}”`}
      pill={<Pill tone={story.verdict ? "gain" : "grey"}>{judgmentAnswer(story.verdict, story.confidence)}</Pill>}
      at={entry.at}
    >
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <WhoChip who={{ _tag: "source", source: "automation" }}>
          <AutomationName name={story.automation} id={entry.refs.automationId} />
        </WhoChip>
      </span>
      {story.reason === "" ? null : <Why>{story.reason}</Why>}
    </Line>
  )
}
