import { InContext, KitPage, KitSection, UsageNote } from "../../kit/Page.tsx"
import { StateSwitch } from "../../kit/StateSwitch.tsx"
import { AgentCardSections } from "./chat/AgentCards.tsx"
import { ChatScreenExample } from "./chat/ChatScreen.tsx"
import { ConfirmCardSections } from "./chat/ConfirmCards.tsx"
import { MemoryScreenExample } from "./chat/MemoryScreen.tsx"
import { MessageSections } from "./chat/Messages.tsx"
import { ResultSection } from "./chat/Results.tsx"
import { TradeCardSections } from "./chat/TradeCards.tsx"

export function ChatPage() {
  return (
    <KitPage
      title="Assistant"
      intro="The chat page and the memory page, as the web app's assistant feature lays them out, then every piece of a conversation. Every name, amount and answer here is an example, and Face ID is simulated."
    >
      <KitSection
        name="Screen"
        purpose="The chat page: the chats' sidebar, the conversation's title and agent, the thread (your messages, bluechip's tool rows, result cards and chat cards, then its answer) and the composer. Before the first message it's a start screen with ideas."
        source="@bluechip/ui/bluechip/chat-conversation"
        usedIn={["assistant"]}
      >
        <StateSwitch
          label="Chat page"
          states={[
            {
              label: "Answered",
              render: () => (
                <InContext frame="page">
                  <ChatScreenExample state="answer" />
                </InContext>
              )
            },
            {
              label: "Start",
              render: () => (
                <InContext frame="page">
                  <ChatScreenExample state="start" />
                </InContext>
              )
            },
            {
              label: "Loading",
              render: () => (
                <InContext frame="page">
                  <ChatScreenExample state="loading" />
                </InContext>
              )
            },
            {
              label: "Didn't load",
              render: () => (
                <InContext frame="page">
                  <ChatScreenExample state="failed" />
                </InContext>
              )
            },
            {
              label: "Budget spent",
              render: () => (
                <InContext frame="page">
                  <ChatScreenExample state="spent" />
                </InContext>
              )
            },
            {
              label: "Phone",
              render: () => (
                <InContext frame="phone" className="p-0 overflow-hidden">
                  <ChatScreenExample state="answer" />
                </InContext>
              )
            }
          ]}
        />
      </KitSection>

      <KitSection
        name="Memory screen"
        purpose="What the assistant remembers about you: the guesses waiting for you on top, then what it uses by kind, each with where it came from and how often answers used it; searchable, filtered by kind, to export, and to delete one or all."
        source="@bluechip/ui/components/tabs"
        usedIn={["assistant"]}
      >
        <StateSwitch
          label="Memory page"
          states={[
            {
              label: "Memories",
              render: () => (
                <InContext frame="page">
                  <MemoryScreenExample state="memories" />
                </InContext>
              )
            },
            {
              label: "Nothing yet",
              render: () => (
                <InContext frame="page">
                  <MemoryScreenExample state="empty" />
                </InContext>
              )
            },
            {
              label: "No match",
              render: () => (
                <InContext frame="page">
                  <MemoryScreenExample state="noMatch" />
                </InContext>
              )
            },
            {
              label: "Loading",
              render: () => (
                <InContext frame="page">
                  <MemoryScreenExample state="loading" />
                </InContext>
              )
            },
            {
              label: "Didn't load",
              render: () => (
                <InContext frame="page">
                  <MemoryScreenExample state="failed" />
                </InContext>
              )
            },
            {
              label: "Phone",
              render: () => (
                <InContext frame="phone" className="p-0 overflow-hidden">
                  <MemoryScreenExample state="memories" />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Reached from Settings and from a memory card's See what bluechip remembers. A guess is kept only with Remember; deleting a memory also deletes the conversation turn it came from."
          copy={[
            "Provenance reads as people say it: You said it on Tue 24 Nov, 09:12; Inferred on Fri 27 Nov, 72% sure.",
            "Usage: Used in 3 answers, last 2 h ago, or Not used in an answer yet."
          ]}
        />
      </KitSection>

      <MessageSections />
      <ResultSection />
      <TradeCardSections />
      <AgentCardSections />
      <ConfirmCardSections />
    </KitPage>
  )
}
