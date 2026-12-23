import { KitPage } from "../../kit/Page.tsx"
import { AgentCardSections } from "./chat/AgentCards.tsx"
import { ConfirmCardSections } from "./chat/ConfirmCards.tsx"
import { MemorySection } from "./chat/Memory.tsx"
import { MessageSections } from "./chat/Messages.tsx"
import { ResultSection } from "./chat/Results.tsx"
import { StartSections } from "./chat/Start.tsx"
import { TradeCardSections, WithdrawalSection } from "./chat/TradeCards.tsx"

export function ChatPage() {
  return (
    <KitPage title="Assistant" intro="The pieces of a conversation with bluechip, and what it remembers.">
      <StartSections />
      <MessageSections />
      <ResultSection />
      <TradeCardSections />
      <WithdrawalSection />
      <AgentCardSections />
      <ConfirmCardSections />
      <MemorySection />
    </KitPage>
  )
}
