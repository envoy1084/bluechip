// The conversation's own pieces: a message with its tool rows, a turn that stopped early, and the composer.
import { AnswerRating, type AnswerRatingValue } from "@bluechip/ui/bluechip/answer-rating"
import { ChatComposer } from "@bluechip/ui/bluechip/chat-composer"
import { ChatMessage } from "@bluechip/ui/bluechip/chat-message"
import { ChatNotice } from "@bluechip/ui/bluechip/chat-notice"
import { ToolCallRow } from "@bluechip/ui/bluechip/tool-call-row"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AgentPicker } from "./AgentPicker.tsx"
import { ANSWER, NIMBUS, NOTICES, QUESTION, TOOL_ROWS } from "./examples.ts"
import { StreamedAnswer, useTurns } from "./Stream.tsx"

/** The turn's tool rows, in a wrapping row as `Thread` lays them out. */
function ToolRows({ running = false }: { readonly running?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {TOOL_ROWS.map((row, index) =>
        running && index === TOOL_ROWS.length - 1 ?
          <ToolCallRow key={row.id} state="running" label="Searching the web…" /> :
          (
            <ToolCallRow
              key={row.id}
              state={row.state}
              label={row.label}
              {...(row.result === undefined ? {} : { result: row.result })}
            />
          )
      )}
    </div>
  )
}

/** The composer as the chat page sets it: large, with who the trades go through in its corner. */
function Composer({ onSend, sending = false, onStop, locked = false }: {
  readonly onSend: (message: string) => void
  readonly sending?: boolean
  readonly onStop?: () => void
  readonly locked?: boolean
}) {
  const [agentId, setAgentId] = useState<string | null>(NIMBUS.id)
  return (
    <ChatComposer
      onSend={onSend}
      sending={sending}
      {...(onStop === undefined ? {} : { onStop })}
      size="lg"
      leading={<AgentPicker agentId={agentId} onChange={setAgentId} locked={locked} />}
    />
  )
}

/** An answer streaming in, with Replay to watch it again. */
function Streaming() {
  const [run, setRun] = useState(0)
  return (
    <div className="grid gap-4">
      <StreamedAnswer key={run} text={ANSWER} toolCalls={<ToolRows />} />
      <Button variant="secondary" size="sm" className="justify-self-start" onClick={() => setRun(run + 1)}>
        <Icon name="refresh" size={14} />Replay
      </Button>
    </div>
  )
}

/** An answer's thumbs, as they answer a click: up stays chosen; down would open the feedback dialog in the app. */
function Rating({ sending = false }: { readonly sending?: boolean }) {
  const [value, setValue] = useState<AnswerRatingValue>(null)
  return <AnswerRating value={value} onRate={setValue} sending={sending} className="-ml-1.5" />
}

/** The composer over the turns it sends: type, send, and Stop while the answer comes in. */
function LiveComposer() {
  const turns = useTurns()
  return (
    <div className="grid gap-5">
      {turns.view}
      <Composer
        onSend={turns.send}
        sending={turns.answering}
        onStop={turns.stop}
        locked={turns.view.length > 0}
      />
    </div>
  )
}

export function MessageSections() {
  return (
    <>
      <KitSection
        name="Chat message"
        purpose="One turn, yours or bluechip's."
        source="@bluechip/ui/bluechip/chat-message"
        usedIn={["assistant"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              {
                label: "Answered",
                render: () => (
                  <div className="grid gap-5">
                    <ChatMessage from="you" text={QUESTION} />
                    <ChatMessage from="bluechip" text={ANSWER} toolCalls={<ToolRows />} footer={<Rating />} />
                  </div>
                )
              },
              { label: "Streaming", render: () => <Streaming /> },
              {
                label: "Thinking",
                render: () => <ChatMessage from="bluechip" status="streaming" toolCalls={<ToolRows running />} />
              },
              {
                label: "Didn't finish",
                render: () => (
                  <ChatMessage
                    from="bluechip"
                    text="Nvidia closed at $181.42, up 2.4% today."
                    status="error"
                    error="The answer stopped partway. Nothing was changed, so try again."
                    onRetry={() => undefined}
                  />
                )
              },
              {
                label: "Stopped early",
                render: () => (
                  <div className="grid gap-2.5">
                    {NOTICES.map((notice) => (
                      <ChatNotice key={notice.label} icon={notice.icon} quiet={notice.quiet}>
                        {notice.message}
                      </ChatNotice>
                    ))}
                  </div>
                )
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="Every turn of a chat"
          props={[
            ["from", "you or bluechip."],
            ["text", "Markdown for bluechip, with [[NVDA]] for a ticker chip."],
            ["toolCalls", "ToolCallRows: running, done with a result, or failed."],
            ["attachments", "Result cards and chat cards, above the text."],
            ["status", "streaming, done or error (with onRetry)."],
            ["footer", "Under a finished answer: its rating."]
          ]}
          copy={["Say what it can't know: I can't tell you what the results will be."]}
        />
      </KitSection>

      <KitSection
        name="Answer rating"
        purpose="A thumb up or down on one of bluechip's answers."
        source="@bluechip/ui/bluechip/answer-rating"
        usedIn={["assistant"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "Not rated", render: () => <Rating /> },
              { label: "Rated up", render: () => <AnswerRating value="up" onRate={() => undefined} /> },
              { label: "Sending", render: () => <Rating sending /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Under each finished answer of bluechip's"
          props={[
            ["value", "up, down or null: the thumb that stays chosen."],
            ["onRate", "Up is sent at once; down asks what went wrong in the feedback dialog."],
            ["sending", "Both thumbs wait while a rating is sent."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Chat composer"
        purpose="Enter sends, Shift+Enter adds a line."
        source="@bluechip/ui/bluechip/chat-composer"
        usedIn={["assistant"]}
      >
        <InContext frame="card">
          <LiveComposer />
        </InContext>
        <UsageNote
          when="Once per chat"
          props={[
            ["leading", "The agent picker; locked once the chat starts."],
            ["sending, onStop", "Send turns into Stop while an answer comes in."],
            ["defaultMessage", "Put in the box from elsewhere."]
          ]}
        />
      </KitSection>
    </>
  )
}
