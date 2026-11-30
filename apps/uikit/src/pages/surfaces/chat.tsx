import { KitPage } from "../../kit/Page.tsx"
import { AgentCardSections } from "./chat/AgentCards.tsx"
import { ConfirmCardSections } from "./chat/ConfirmCards.tsx"
import { MessageSections } from "./chat/Messages.tsx"
import { ResultSection } from "./chat/Results.tsx"
import { TradeCardSections } from "./chat/TradeCards.tsx"

export function ChatPage() {
  return (
    <KitPage title="Assistant" intro="The pieces of a conversation with bluechip.">
      <MessageSections />
      <ResultSection />
      <TradeCardSections />
      <AgentCardSections />
      <ConfirmCardSections />
    </KitPage>
  )
}
