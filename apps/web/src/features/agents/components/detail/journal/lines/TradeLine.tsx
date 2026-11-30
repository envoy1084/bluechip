import type { JournalEntry } from "@bluechip/domain/journal/Journal"
import { IllustrationTile } from "@bluechip/ui/bluechip/illustration-tile"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import type { JournalStory } from "../../../../model/journalStory.ts"
import { MOMENT_LABEL, momentNote } from "../../../../model/journalText.ts"
import { Decided, Line, MOMENT_LOOK, Pill, Why } from "./LineFrame.tsx"

/** A trade at one moment: its stock, what was decided and why, tinted when it needs you or was blocked. */
export function TradeLine(
  { entry, story }: Readonly<{ entry: JournalEntry; story: Extract<JournalStory, { _tag: "Trade" }> }>
) {
  const look = MOMENT_LOOK[story.moment]
  const note = momentNote(story.moment, story.side)
  const decided = story.moment === "blocked" ?
    [story.policy, story.decision].filter((part) => part !== null).join(": ") :
    story.decision

  return (
    <Line
      lead={story.symbol === null ?
        <IllustrationTile name="coins" /> :
        <TickerChip symbol={story.symbol} size="md" className="mt-0.5 self-start" />}
      title={story.trade}
      pill={<Pill tone={look.tone}>{MOMENT_LABEL[story.moment]}</Pill>}
      at={entry.at}
      tint={(story.moment === "needsApproval" && "bg-[linear-gradient(180deg,#f8f9ff,#f3f5ff)]") ||
        (story.moment === "blocked" && "bg-[linear-gradient(180deg,#fff8f6,#fff3ef)]")}
    >
      {decided === null || decided === "" ? null : <Decided icon={look.icon} tone={look.tone}>{decided}</Decided>}
      {note === null ?
        null :
        story.moment === "sent" ?
        <Decided icon={look.icon} tone="gain">{note}</Decided> :
        <span className="text-label-sm text-g-600">{note}</span>}
      {story.why === null ? null : <Why>{story.why}</Why>}
    </Line>
  )
}
