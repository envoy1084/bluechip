// The chat's trade cards: your own trade prepared for Face ID (`ApprovalCard` in the web), and a trade followed live
// once it's on its way (the intents feature's trade view, inside a `ChatCard`).
import { ChatCard } from "@bluechip/ui/bluechip/chat-card"
import { FairPriceCheck, OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { Outcome } from "@bluechip/ui/bluechip/outcome"
import { PasskeyButton } from "@bluechip/ui/bluechip/passkey-button"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { TradeApprovalCard } from "@bluechip/ui/bluechip/trade-approval-card"
import { TradeFill } from "@bluechip/ui/bluechip/trade-receipt"
import { Button } from "@bluechip/ui/components/button"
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

/** A trade on its way, then filled or failed, as the trade view follows it on Base. */
export function TradeProgress({ stage, onAgain }: {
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
        description={stage === "filled" ?
          "It's in your portfolio." :
          stage === "failed" ?
          "Base didn't take it. Nothing was bought, and your cash is where it was." :
          "Base confirms it in a couple of seconds."}
        actions={stage === "sending" ?
          undefined :
          <Button variant="secondary" onClick={onAgain}>{stage === "filled" ? "Trade again" : "Done"}</Button>}
      />
      {stage === "filled" ? <TradeFill side="buy" total={50} shares={0.2756} price={181.42} txUrl={TX_URL} /> : null}
    </ChatCard>
  )
}

/** Your trade from chat: Face ID here sends it, and the card turns into the trade on its way. */
export function ApprovalExample() {
  const [stage, setStage] = useState<"asking" | "sending" | "filled">("asking")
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
      reason="You asked for $50 of Nvidia before Wednesday's results."
      action={<PasskeyButton doneLabel="Sent" onAuthenticate={approve}>Buy with Face ID</PasskeyButton>}
    />
  )
}

export function TradeCardSections() {
  return (
    <>
      <KitSection
        name="Trade approval card"
        purpose="Your own trade from chat, prepared for Face ID, with exactly what it does at the quoted price. Nothing happens unless you approve it here; a request that ran out is prepared again with a fresh quote when you approve."
        source="@bluechip/ui/bluechip/trade-approval-card"
        usedIn={["assistant"]}
      >
        <InContext frame="card" className="grid justify-items-center">
          <StateSwitch
            states={[
              { label: "Waiting for Face ID", render: () => <ApprovalExample /> },
              {
                label: "Prices paused, first trade",
                render: () => (
                  <TradeApprovalCard
                    title="Buy $50.00 of Nvidia"
                    detail="At the pool's price now, checked against Chainlink's"
                    preview={<NvidiaQuote />}
                    warnings={[
                      "The market is closed, so prices are paused. It trades at the pool's price.",
                      "The pool's price is further from Chainlink's than usual."
                    ]}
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
                    problem="You cancelled Face ID, so nothing was bought. Approve it when you're ready."
                    action={
                      <PasskeyButton doneLabel="Sent" onAuthenticate={faceIdCancelled}>Buy with Face ID</PasskeyButton>
                    }
                  />
                )
              }
            ]}
          />
        </InContext>
        <UsageNote
          when="Only for a trade you sign yourself. An agent's trade over its largest trade waits in approvals instead, and its card in chat follows it live."
          props={[
            ["title, detail", "The trade in words (Buy $50.00 of Nvidia), and the price it's at."],
            ["preview", "The quote's rows: pay, price, get, the fair price check, the least out."],
            ["warnings", "Prices paused, or the pool further from Chainlink's than usual."],
            ["setsUpAccount", "This trade also sets up your account on Base."],
            ["action", "A PasskeyButton: Buy with Face ID or Sell with Face ID, done as Sent."]
          ]}
          copy={["The button says what it does and how: Buy with Face ID."]}
        />
      </KitSection>

      <KitSection
        name="Trade in chat"
        purpose="A trade once it's on its way, followed live: the wait, then what it bought with its receipt, or that it didn't go through. The intents feature draws it; the chat puts it in a quiet card."
        source="@bluechip/ui/bluechip/trade-receipt"
        usedIn={["assistant", "intents"]}
      >
        <InContext frame="card" className="grid justify-items-center">
          <StateSwitch
            states={[
              { label: "Filled", render: () => <TradeProgress stage="filled" /> },
              { label: "On its way", render: () => <TradeProgress stage="sending" /> },
              { label: "Failed", render: () => <TradeProgress stage="failed" /> }
            ]}
          />
        </InContext>
        <UsageNote
          when="In place of the approval card once you signed, and for every agent trade the assistant asked for (tagged Agent trade)."
          props={[
            ["Outcome tone", "pending while Base takes it, success once filled, failure when refused."],
            ["TradeFill", "What filled: paid, shares and price, with the transaction on Base."]
          ]}
          copy={["A failure says what didn't happen: Nothing was bought."]}
        />
      </KitSection>
    </>
  )
}
