// The chat's trade cards: your own trade prepared for Face ID (`ApprovalCard` in the web), a trade followed live once
// it's on its way (the intents feature's trade view, inside a `ChatCard`), and a withdrawal the assistant proposed.
import { shortAddress } from "@bluechip/ui/bluechip/address-chip"
import { ChatCard, ChatCardHeadline, ChatCardNote } from "@bluechip/ui/bluechip/chat-card"
import { EnsName } from "@bluechip/ui/bluechip/ens-name"
import { NameAvatar } from "@bluechip/ui/bluechip/name-avatar"
import { FairPriceCheck, OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { Outcome } from "@bluechip/ui/bluechip/outcome"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { TradeApprovalCard } from "@bluechip/ui/bluechip/trade-approval-card"
import { TradeFill } from "@bluechip/ui/bluechip/trade-receipt"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { faceId, faceIdCancelled } from "../account-frames/faceId.ts"

const TX_URL = `https://basescan.org/tx/0x${"5e".repeat(32)}`

/** The quote as `QuoteSummary` reads it: the stock, what you pay, the price, what you get and the fair price check. */
function NvidiaQuote({ outside = false }: { readonly outside?: boolean }) {
  return (
    <OrderPreview>
      <OrderPreviewRow label="Buy">
        <TickerChip symbol="NVDA" size="sm" />
        Nvidia
      </OrderPreviewRow>
      <OrderPreviewRow label="You pay">$50.00</OrderPreviewRow>
      <OrderPreviewRow label="Price">$181.42 a share</OrderPreviewRow>
      <OrderPreviewRow label="You get about">0.2756 shares</OrderPreviewRow>
      <OrderPreviewRow label="Fair price check">
        {outside ?
          <FairPriceCheck passed={false}>1.32% worse than Chainlink's price</FairPriceCheck> :
          <FairPriceCheck>Within 1%</FairPriceCheck>}
      </OrderPreviewRow>
      <OrderPreviewRow label="At least, after 0.5% slippage">0.2742 shares</OrderPreviewRow>
    </OrderPreview>
  )
}

/** A plan's trades as `PlanQuotes` lists them, sales first, each with what it does at its quote. */
function PlanList() {
  const trades = [
    { symbol: "TSLA", what: "Sell Tesla", outcome: "0.5000 shares for about $171.20" },
    { symbol: "NVDA", what: "Buy Nvidia", outcome: "$100.00 for about 0.5512 shares" },
    { symbol: "AAPL", what: "Buy Apple", outcome: "$70.00 for about 0.2811 shares" }
  ]
  return (
    <ul className="grid divide-y divide-ink/5 rounded-md bg-g-50 px-3.5">
      {trades.map((trade) => (
        <li key={trade.symbol} className="flex items-center gap-3 py-2.5">
          <TickerChip symbol={trade.symbol} size="sm" />
          <div className="grid min-w-0 flex-1 gap-0.5">
            <b className="text-label font-semibold">{trade.what}</b>
            <span className="text-label-sm text-g-500 tabular-nums">{trade.outcome}</span>
          </div>
        </li>
      ))}
    </ul>
  )
}

/** A trade on its way, then filled or failed, as the trade view follows it on Base. */
function TradeProgress({ stage, onAgain }: {
  readonly stage: "sending" | "filled" | "failed"
  readonly onAgain?: () => void
}) {
  return (
    <ChatCard tag="Your trade" icon="face-id" tone="quiet">
      <Outcome
        tone={stage === "filled" ? "success" : stage === "failed" ? "failure" : "pending"}
        title={stage === "filled" ?
          "Bought $50.00 of Nvidia" :
          stage === "failed" ?
          "Your buy didn't go through" :
          "Buying $50.00 of Nvidia"}
        {...(stage === "filled" ? {} : {
          description: stage === "failed" ?
            "Base turned it down. You can try again in a moment." :
            "Confirming on Base, usually a few seconds."
        })}
        actions={stage === "sending" ?
          undefined :
          <Button variant="secondary" onClick={onAgain}>{stage === "filled" ? "Trade again" : "Done"}</Button>}
      >
        {stage === "filled" ? <TradeFill side="buy" total={50} shares={0.2756} price={181.42} txUrl={TX_URL} /> : null}
      </Outcome>
    </ChatCard>
  )
}

/** Your trade from chat: Face ID here sends it, and the card turns into the trade on its way. */
function ApprovalExample({ initial = "asking" }: { readonly initial?: "asking" | "failed" }) {
  const [stage, setStage] = useState<"asking" | "sending" | "filled" | "failed">(initial)
  const approve = async () => {
    await faceId()
    setStage("sending")
    setTimeout(() => setStage("filled"), 2000)
  }

  if (stage !== "asking") return <TradeProgress stage={stage} onAgain={() => setStage("asking")} />

  return (
    <TradeApprovalCard
      title="Buy $50.00 of Nvidia"
      detail="At the pool's price now, checked against Chainlink's"
      preview={<NvidiaQuote />}
      action={<PasskeyButton doneLabel="Sent" onAuthenticate={approve}>Buy with Face ID</PasskeyButton>}
    />
  )
}

export function TradeCardSections() {
  return (
    <KitSection
      name="Trade approval card"
      purpose="Your own trade from chat, sent with Face ID."
      source="@bluechip/ui/bluechip/trade-approval-card"
      usedIn={["assistant"]}
    >
      <InContext frame="card" className="grid justify-items-center">
        <StateSwitch
          states={[
            { label: "Waiting for Face ID", render: () => <ApprovalExample /> },
            {
              label: "Prices paused",
              render: () => (
                <TradeApprovalCard
                  title="Buy $50.00 of Nvidia"
                  detail="At the pool's price now, checked against Chainlink's"
                  preview={<NvidiaQuote />}
                  warnings={["The market is closed, so prices are paused. It trades at the pool's price."]}
                  setsUpAccount
                  action={<PasskeyButton doneLabel="Sent" onAuthenticate={faceId}>Buy with Face ID</PasskeyButton>}
                />
              )
            },
            {
              label: "Face ID cancelled",
              render: () => (
                <TradeApprovalCard
                  title="Buy $50.00 of Nvidia"
                  detail="At the pool's price now, checked against Chainlink's"
                  preview={<NvidiaQuote outside />}
                  problem="You cancelled Face ID. Nothing was bought."
                  action={
                    <PasskeyButton doneLabel="Sent" errorMessage={null} onAuthenticate={faceIdCancelled}>
                      Buy with Face ID
                    </PasskeyButton>
                  }
                />
              )
            },
            {
              label: "A plan of trades",
              render: () => (
                <TradeApprovalCard
                  title="Sell Tesla, then buy Nvidia and Apple"
                  detail="One Face ID sends them together, all or nothing, each checked against Chainlink's price"
                  preview={<PlanList />}
                  action={
                    <PasskeyButton doneLabel="Sent" errorMessage={null} onAuthenticate={faceId}>
                      Confirm 3 trades with Face ID
                    </PasskeyButton>
                  }
                />
              )
            },
            { label: "Didn't go through", render: () => <ApprovalExample initial="failed" /> }
          ]}
        />
      </InContext>
      <UsageNote
        when="Only for a trade you sign"
        props={[
          ["preview", "The quote: pay, price, get, the fair price check."],
          ["warnings", "Prices paused, or the pool far from Chainlink's."],
          ["action", "A PasskeyButton; the card becomes the trade on its way."],
          ["errorMessage", "On the PasskeyButton: null when the card's problem says why, so it isn't said twice."]
        ]}
        copy={[
          "A failure says what didn't happen: Nothing was bought.",
          "A plan's button counts its trades: Confirm 3 trades with Face ID."
        ]}
      />
    </KitSection>
  )
}

const RECIPIENT = `0x${"7c2f".repeat(10)}`

/** A withdrawal the assistant proposed (`WithdrawalCard` in the web): to whom, how much, and Review and send. */
function WithdrawalCard({ ethereumOnly = false, named = true }: {
  readonly ethereumOnly?: boolean
  readonly named?: boolean
}) {
  return (
    <ChatCard
      tag="Withdrawal"
      icon="upload"
      tone="quiet"
      footer={
        <Button>
          Review and send<Icon name="arrow-right" size={16} />
        </Button>
      }
    >
      <ChatCardHeadline
        media={<NameAvatar address={RECIPIENT} size="lg" />}
        title={named ?
          <EnsName name="maya.eth" address={RECIPIENT} /> :
          <span title={RECIPIENT} className="font-mono">{shortAddress(RECIPIENT)}</span>}
        detail="$250.00 in USDC on Base"
      />
      {ethereumOnly ?
        (
          <ChatCardNote icon="warning" tone="warn">
            This name only lists an Ethereum address. Send on Base only if you know it receives there.
          </ChatCardNote>
        ) :
        null}
    </ChatCard>
  )
}

export function WithdrawalSection() {
  return (
    <KitSection
      name="Withdrawal card"
      purpose="Money out the assistant proposed, opened in the withdraw review, filled in."
      source="@bluechip/ui/bluechip/chat-card"
      usedIn={["assistant"]}
    >
      <InContext frame="card">
        <StateSwitch
          states={[
            { label: "To a name", render: () => <WithdrawalCard /> },
            { label: "To an address", render: () => <WithdrawalCard named={false} /> },
            { label: "Ethereum address only", render: () => <WithdrawalCard ethereumOnly /> }
          ]}
        />
      </InContext>
      <UsageNote
        when="When the assistant proposes sending money out"
        copy={["Nothing sends from the card: Review and send opens the withdraw review, and only Face ID there sends."]}
      />
    </KitSection>
  )
}
