import type { Card } from "@bluechip/domain/assistant/Card"
import { shortAddress } from "@bluechip/ui/bluechip/address-chip"
import { ChatCard, ChatCardHeadline, ChatCardNote } from "@bluechip/ui/bluechip/chat-card"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { ButtonLink } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { formatMoney } from "@bluechip/ui/lib/format"
import { Link } from "@tanstack/react-router"
import { usdcDollars } from "../../../../lib/amounts.ts"

/**
 * A withdrawal the assistant proposed: how much, to whom (the name and the address it resolved to), and Review and
 * send, which opens the withdraw review filled in. Nothing sends from the card: only Face ID there does.
 */
export function WithdrawalCard({ card }: Readonly<{ card: Extract<Card, { _tag: "Withdrawal" }> }>) {
  const { recipient, amount } = card
  // A plain address comes back as its own name.
  const named = recipient.name !== recipient.address
  const to = named ? recipient.name : recipient.address

  return (
    <ChatCard
      tag="Withdrawal"
      icon="upload"
      tone="quiet"
      footer={
        <ButtonLink
          render={<Link to="/portfolio" search={{ withdrawTo: to, withdrawAmount: amount.toString() }} />}
        >
          Review and send<Icon name="arrow-right" size={16} />
        </ButtonLink>
      }
    >
      <ChatCardHeadline
        title={
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span className="shrink-0">Send {formatMoney(usdcDollars(amount))} to</span>
            {named ?
              <EnsName name={recipient.name} address={recipient.address} /> :
              <span className="font-mono">{shortAddress(recipient.address)}</span>}
          </span>
        }
        detail={
          <>
            <span title={recipient.address} className="font-mono">{shortAddress(recipient.address)}</span>
            {recipient.bluechip ? ", a bluechip account" : " on Base"}
          </>
        }
      />
      {recipient.source === "ethereumOnly" ?
        (
          <ChatCardNote icon="warning" tone="warn">
            This name only lists an Ethereum address. Send on Base only if you know it receives there.
          </ChatCardNote>
        ) :
        recipient.source === "anyChain" ?
        <ChatCardNote icon="info">This name lists one address for every network.</ChatCardNote> :
        null}
    </ChatCard>
  )
}
