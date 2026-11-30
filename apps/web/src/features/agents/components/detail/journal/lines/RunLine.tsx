import type { JournalEntry } from "@bluechip/domain/journal/Journal"
import { IllustrationTile } from "@bluechip/ui/bluechip/illustration-tile"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Icon } from "@bluechip/ui/icons/icon"
import { WhoChip } from "../../../../../../components/WhoChip.tsx"
import { RUN_OUTCOME } from "../../../../../../lib/automationWords.ts"
import type { JournalStory } from "../../../../model/journalStory.ts"
import { judgmentAnswer, runIllustration, runsWhen } from "../../../../model/journalText.ts"
import type { JudgedEntry } from "../../../../model/journalTimeline.ts"
import { AutomationName, Line, Pill, Why } from "./LineFrame.tsx"

/** What the journal knows of one of the agent's automations: its trigger's type and what sets it off, in words. */
export interface AutomationTrigger {
  readonly type: string
  readonly when: string
}

/** A run's judgments, inside it: each question the model was asked, its answer and why. */
function Judgments({ judgments }: Readonly<{ judgments: ReadonlyArray<JudgedEntry> }>) {
  return (
    <span className="mt-0.5 grid gap-2 rounded-[10px] px-3 py-2.5 surface-well">
      {judgments.map(({ entry, story }) => (
        <span key={entry.id} className="grid gap-0.5">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm">
            <Icon name="scales" size={13} className="shrink-0 text-g-500" />
            <span className="min-w-0 font-semibold text-g-800">Judged “{story.headline}”</span>
            <Pill tone={story.verdict ? "gain" : "grey"}>{judgmentAnswer(story.verdict, story.confidence)}</Pill>
          </span>
          {story.reason === "" ? null : <span className="pl-[21px] text-label-sm text-g-600">{story.reason}</span>}
        </span>
      ))}
    </span>
  )
}

/**
 * A run of one of its automations: what set it off as its illustration, its name linking to it with how it ended,
 * what sets it off and why it ended so, and the judgments made on the way.
 */
export function RunLine(
  { entry, story, judgments, trigger }: Readonly<{
    entry: JournalEntry
    story: Extract<JournalStory, { _tag: "Run" }>
    judgments: ReadonlyArray<JudgedEntry>
    trigger: AutomationTrigger | undefined
  }>
) {
  return (
    <Line
      lead={<IllustrationTile name={runIllustration(trigger?.type)} />}
      title={<AutomationName name={story.automation} id={entry.refs.automationId} />}
      pill={<StatusPill tone={RUN_OUTCOME[story.outcome].tone}>{RUN_OUTCOME[story.outcome].label}</StatusPill>}
      at={entry.at}
      tint={story.outcome === "failed" && "bg-[linear-gradient(180deg,#fff8f6,#fff3ef)]"}
    >
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-label-sm text-g-500">
        <WhoChip who={{ _tag: "source", source: "automation" }} />
        {trigger === undefined ? null : <span className="min-w-0">{runsWhen(trigger.when)}</span>}
      </span>
      {story.reason === "" ? null : <Why>{story.reason}</Why>}
      {judgments.length === 0 ? null : <Judgments judgments={judgments} />}
    </Line>
  )
}
