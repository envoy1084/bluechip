// The conversation's own pieces: a message, a tool row, the composer, a notice and the web pages an answer leaned on.
import { ChatComposer } from "@bluechip/ui/bluechip/chat-composer"
import { ChatMessage } from "@bluechip/ui/bluechip/chat-message"
import { ChatNotice } from "@bluechip/ui/bluechip/chat-notice"
import { ResearchCard } from "@bluechip/ui/bluechip/research-card"
import { ToolCallRow } from "@bluechip/ui/bluechip/tool-call-row"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AgentPicker } from "./AgentPicker.tsx"
import { ANSWER, CITATIONS, NIMBUS, NOTICES, QUESTION, RESEARCH_QUERY, TOOL_ROWS } from "./examples.ts"

/** The turn's tool rows, in a wrapping row as `Thread` lays them out. */
export function ToolRows({ running = false }: { readonly running?: boolean }) {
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
export function Composer(
  { sending = false, locked = false }: { readonly sending?: boolean; readonly locked?: boolean }
) {
  const [agentId, setAgentId] = useState<string | null>(NIMBUS.id)
  return (
    <ChatComposer
      onSend={() => undefined}
      sending={sending}
      onStop={() => undefined}
      size="lg"
      leading={<AgentPicker agentId={agentId} onChange={setAgentId} locked={locked} />}
    />
  )
}

export function MessageSections() {
  return (
    <>
      <KitSection
        name="Chat message"
        purpose="One message. Yours on the right in a soft bubble; bluechip's on the left with the chip mark and no bubble, so a long answer reads like a page: what it checked, what that found, its answer in markdown, then any problem."
        source="@bluechip/ui/bluechip/chat-message"
        usedIn={["assistant"]}
      >
        <InContext frame="card" className="grid gap-5">
          <StateSwitch
            states={[
              {
                label: "Answered",
                render: () => (
                  <div className="grid gap-5">
                    <ChatMessage from="you" text={QUESTION} />
                    <ChatMessage from="bluechip" text={ANSWER} toolCalls={<ToolRows />} />
                  </div>
                )
              },
              {
                label: "Streaming",
                render: () => (
                  <ChatMessage
                    from="bluechip"
                    text={ANSWER.slice(0, 160)}
                    status="streaming"
                    toolCalls={<ToolRows />}
                  />
                )
              },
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
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="Every turn of the conversation. Tool rows go in toolCalls, result cards and chat cards in attachments, above the text so they stay put while it streams in under them."
          props={[
            ["from", "you or bluechip."],
            ["text", "bluechip's is markdown, with [[NVDA]] for a ticker chip; yours is plain text."],
            ["status", "streaming shows three dots until text arrives, then a caret after it."],
            ["internalLink", "How links to the app's own pages open: in place, by the router."],
            ["error, onRetry", "What went wrong and Try again, on the last turn only."]
          ]}
          copy={["The answer says what it can't know: I can't tell you what the results will be."]}
        />
      </KitSection>

      <KitSection
        name="Tool call row"
        purpose="What bluechip checked for a turn, one row per tool: running with an ellipsis, done with what it found in a word or a number, or that it didn't finish."
        source="@bluechip/ui/bluechip/tool-call-row"
        usedIn={["assistant"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              {
                label: "Done",
                render: () => <ToolCallRow state="done" label="Looked up the stock" result="$181.42" />
              },
              { label: "Running", render: () => <ToolCallRow state="running" label="Reading your portfolio…" /> },
              {
                label: "Failed",
                render: () => <ToolCallRow state="failed" label="Didn't finish getting a quote" />
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="In a bluechip message's toolCalls, in the order the tools ran."
          props={[[
            "label",
            "Running: Reading your portfolio…; done: Read your portfolio; failed: Didn't finish reading your portfolio."
          ], [
            "result",
            "A word or a number it found."
          ]]}
        />
      </KitSection>

      <KitSection
        name="Chat composer"
        purpose="The box you write in: Enter sends, Shift+Enter adds a line, Stop ends an answer on its way. Its corner holds who the trades go through, picked before the first message and kept after."
        source="@bluechip/ui/bluechip/chat-composer"
        usedIn={["assistant"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={[
              { label: "New chat", render: () => <Composer /> },
              { label: "Started", render: () => <Composer locked /> },
              { label: "Answering", render: () => <Composer locked sending /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="Once per conversation, centred on the start screen and at the bottom of the thread."
          props={[
            ["size", "lg on the chat page."],
            ["leading", "The agent picker: My account or one of your agents, each with its state's dot."],
            ["sending, onStop", "While an answer comes in, Send turns into Stop."],
            ["defaultMessage", "Put in the box from elsewhere, as a question asked on home."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Chat notice"
        purpose="A turn that stopped early, in one line: quiet when you did it (cancelled, the connection dropped), a warning otherwise."
        source="@bluechip/ui/bluechip/chat-notice"
        usedIn={["assistant"]}
      >
        <InContext frame="card">
          <StateSwitch
            states={NOTICES.map((notice) => ({
              label: notice.label,
              render: () => <ChatNotice icon={notice.icon} quiet={notice.quiet}>{notice.message}</ChatNotice>
            }))}
          />
        </InContext>
        <UsageNote
          when="For the Error card a turn ends with. A spent budget also shows above the composer as an Alert, with when it resets."
          copy={["Say what happened and what to do: Ask again and I'll carry on.", "Say when nothing was changed."]}
        />
      </KitSection>

      <KitSection
        name="Research card"
        purpose="The web pages the assistant read for an answer, each once, with the words it leaned on. bluechip doesn't check them, and the card says so."
        source="@bluechip/ui/bluechip/research-card"
        usedIn={["assistant"]}
      >
        <InContext frame="card" className="grid justify-items-center">
          <StateSwitch
            states={[
              { label: "Pages", render: () => <ResearchCard query={RESEARCH_QUERY} citations={CITATIONS} /> },
              { label: "Nothing to cite", render: () => <ResearchCard query={RESEARCH_QUERY} citations={[]} /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="After a web search, under its turn's tool rows."
          props={[[
            "citations",
            "Each page's address, title (its site when it has none) and the words cited; repeats are shown once."
          ]]}
        />
      </KitSection>
    </>
  )
}
