import type { Card } from "@bluechip/domain/assistant/Card"
import type { Intent } from "@bluechip/domain/intents/Intent"
import { ChatCard } from "@bluechip/ui/bluechip/chat-card"
import { ChatNotice } from "@bluechip/ui/bluechip/chat-notice"
import { ResearchCard } from "@bluechip/ui/bluechip/research-card"
import type { IconName } from "@bluechip/ui/icons/icon"
import { ApprovalCard } from "./ApprovalCard.tsx"
import { AutomationCard, AutomationControlCard } from "./AutomationCards.tsx"
import type { CardViews } from "./CardViews.ts"
import { AgentControlCard, MemoryCard, SaveTemplateCard } from "./ConfirmCards.tsx"
import { DraftAgentCard } from "./DraftAgentCard.tsx"
import { PolicyChangeCard } from "./PolicyChangeCard.tsx"
import { WithdrawalCard } from "./WithdrawalCard.tsx"

// Stopping early because you did (cancelled, or the connection to you dropped) is quiet; the rest is a warning.
const ERROR_LOOK: Readonly<
  Record<Extract<Card, { _tag: "Error" }>["reason"], { readonly icon: IconName; readonly quiet: boolean }>
> = {
  cancelled: { icon: "stop", quiet: true },
  interrupted: { icon: "bolt-off", quiet: true },
  budget: { icon: "warning", quiet: false },
  rounds: { icon: "warning", quiet: false },
  unavailable: { icon: "warning", quiet: false }
}

/** One card in the conversation, drawn for its kind. `onCard` takes the card as a confirm or dismiss left it. */
export function CardView(
  { card, wave, onCard, Trade, nameOf }: Readonly<
    {
      card: Card
      /** An agent trade's others in its transaction, drawn in the same card. */
      wave?: ReadonlyArray<Intent> | undefined
      onCard: (card: Card) => void
    } & CardViews
  >
) {
  switch (card._tag) {
    case "Trade":
      return (
        <ChatCard
          tag={card.intent.agentId === null
            ? "Your trade"
            : wave !== undefined && wave.length > 0
            ? "Agent trades"
            : "Agent trade"}
          icon={card.intent.agentId === null ? "face-id" : "agent"}
          tone="quiet"
        >
          <Trade intent={card.intent} wave={wave} nameOf={nameOf} />
        </ChatCard>
      )
    case "Approval":
      return <ApprovalCard card={card} Trade={Trade} nameOf={nameOf} />
    case "DraftAgent":
      return <DraftAgentCard card={card} />
    case "PolicyChange":
      return <PolicyChangeCard card={card} />
    case "AgentControl":
      return <AgentControlCard card={card} onCard={onCard} />
    case "SaveTemplate":
      return <SaveTemplateCard card={card} onCard={onCard} />
    case "Automation":
      return <AutomationCard card={card} onCard={onCard} />
    case "AutomationControl":
      return <AutomationControlCard card={card} onCard={onCard} />
    case "Memory":
      return <MemoryCard card={card} onCard={onCard} />
    case "Withdrawal":
      return <WithdrawalCard card={card} />
    case "Research":
      return <ResearchCard query={card.query} citations={card.citations} />
    case "Error":
      return (
        <ChatNotice icon={ERROR_LOOK[card.reason].icon} quiet={ERROR_LOOK[card.reason].quiet}>
          {card.message}
        </ChatNotice>
      )
  }
}
