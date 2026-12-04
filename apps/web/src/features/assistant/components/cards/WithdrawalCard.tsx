import type { Card } from "@bluechip/domain/assistant/Card"
import { RequestId } from "@bluechip/domain/Ids"
import { shortAddress } from "@bluechip/ui/bluechip/address-chip"
import { ChatCard, ChatCardHeadline, ChatCardNote } from "@bluechip/ui/bluechip/chat-card"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { NameAvatar } from "@bluechip/ui/bluechip/name-avatar"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { useAtomSet } from "@effect/atom-react/Hooks"
import { cashDialogAtom, withdrawPrefillAtom } from "../../../../atoms/cashDialog.ts"
import { usdcDollars } from "../../../../lib/amounts.ts"
import { nameAvatarUrl } from "../../../../lib/nameAvatar.ts"

/**
 * A withdrawal the assistant proposed: to whom (their avatar and name, the address on hover, or the address alone), how
 * much, and Review and send, which opens the withdraw review filled in, over the chat. Nothing sends from the card: only Face ID there
 * does.
 */
export function WithdrawalCard({ card }: Readonly<{ card: Extract<Card, { _tag: "Withdrawal" }> }>) {
  const { recipient, amount } = card
  // A plain address comes back as its own name.
  const named = recipient.name !== recipient.address
  const to = named ? recipient.name : recipient.address
  const prefill = useAtomSet(withdrawPrefillAtom)
  const openCash = useAtomSet(cashDialogAtom)

  return (
    <ChatCard
      tag="Withdrawal"
      icon="upload"
      tone="quiet"
      footer={
        // Withdraw opens over the chat, filled in and prepared: no trip to another page.


          <Button
            onClick={() => {
              prefill({ to, amount, requestId: RequestId.make(crypto.randomUUID()) })
              openCash("withdraw")
            }}
          >
            Review and send<Icon name="arrow-right" size={16} />
          </Button>

      }
    >
      <ChatCardHeadline
        media={
          <NameAvatar address={recipient.address} src={named ? nameAvatarUrl(recipient.name) : undefined} size="lg" />
        }
        title={named ?
          <EnsName name={recipient.name} address={recipient.address} /> :
          <span title={recipient.address} className="font-mono">{shortAddress(recipient.address)}</span>}
        detail={`${formatMoney(usdcDollars(amount))} in USDC on Base`}
      />
      {recipient.source === "ethereumOnly" ?
        (
          <ChatCardNote icon="warning" tone="warn">
            This name only lists an Ethereum address. Send on Base only if you know it receives there.
          </ChatCardNote>
        ) :
        null}
    </ChatCard>
  )
}
