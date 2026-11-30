// Trading one by one: the trade box, the quote's order preview, a sent trade's outcome and a filled trade's receipt.
import { TradeReceipt } from "@bluechip/ui/bluechip/trade-receipt"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { NVIDIA } from "./examples.ts"
import { TradeBox, type TradeScenario } from "./TradeBox.tsx"
import { QuoteSummary, QuoteSummarySkeleton, TradeProgress } from "./TradeFacts.tsx"

// Example: Nvidia with Chainlink's price 1.4% under the market's, so the box warns before signing.
const apart = { ...NVIDIA, chainlink: 179.88 }

const SCENARIOS: ReadonlyArray<readonly [label: string, scenario: TradeScenario]> = [
  ["Empty", "empty"],
  ["Getting a price", "quoting"],
  ["Quoted", "quoted"],
  ["More than your cash", "overCash"],
  ["No cash", "noCash"],
  ["Quote failed", "quoteFailed"],
  ["Prices disagree", "apart"],
  ["Prices paused", "paused"],
  ["Can't trade", "notTradable"],
  ["Waiting for Face ID", "signing"]
]

export function TradeSections() {
  return (
    <>
      <KitSection
        name="Trade box"
        purpose="Buy with cash or sell shares of one stock, typed in dollars or shares (the unit pill switches): the amount, the quote, the price checks, then Face ID."
        source="apps/web features/stocks/components/QuoteBox.tsx"
        usedIn={["stocks"]}
      >
        <StateSwitch
          states={SCENARIOS.map(([label, scenario]) => ({
            label,
            render: () => (
              <InContext frame="sheet" className="p-0 shadow-none">
                <TradeBox stock={scenario === "apart" ? apart : NVIDIA} scenario={scenario} />
              </InContext>
            )
          }))}
        />
        <UsageNote
          when="The right column of a stock's page (under the chart on a phone). Buys spend an exact USDC amount and sells sell exact shares; the other unit converts at the current price. Quick amounts show only for a buy with cash; Max fills all your cash or every share."
          copy={[
            "\"Enter an amount. The smallest trade is $1.\"",
            "\"About 0.82183 shares for $150.00.\"",
            "\"That's more than your cash.\" with Add cash beside it.",
            "Buy with Face ID, then Waiting for Face ID…"
          ]}
        />
      </KitSection>

      <KitSection
        name="Order preview"
        purpose="What a trade does, in its side's words and in dollars, as the receipt will say it: the stock, what you pay, at what price, what you get about, the fair-price check against Chainlink and the least you get after slippage."
        source="@bluechip/ui/bluechip/order-preview"
        usedIn={["stocks", "activity", "funding", "agents"]}
      >
        <StateSwitch
          states={[
            {
              label: "Quoted",
              render: () => (
                <InContext frame="sheet">
                  <QuoteSummary stock={NVIDIA} />
                </InContext>
              )
            },
            {
              label: "Prices paused",
              render: () => (
                <InContext frame="sheet">
                  <QuoteSummary stock={NVIDIA} fair="withinPaused" />
                </InContext>
              )
            },
            {
              label: "Fails the check",
              render: () => (
                <InContext frame="sheet">
                  <QuoteSummary stock={NVIDIA} fair="worse" />
                </InContext>
              )
            },
            {
              label: "Loading",
              render: () => (
                <InContext frame="sheet">
                  <QuoteSummarySkeleton stock={NVIDIA} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="OrderPreview with an OrderPreviewRow per fact, in a grey well: a trade's quote, its details in activity, a withdrawal's review. FairPriceCheck says the check's answer with its mark."
          props={[["label", "The row's words: You pay, Price, You get about."], [
            "passed",
            "FairPriceCheck: false when the price is too far from Chainlink's."
          ]]}
          copy={[
            "\"$182.52 a share\".",
            "\"Within 1%\", \"Within 0.5%\" while prices are paused, \"1.34% worse than Chainlink's price\"."
          ]}
        />
      </KitSection>

      <KitSection
        name="Trade progress"
        purpose="A sent trade in one place from the send to its end: a short wait while Base takes it, then the fill (shares, price, total) and the way to the next one, or that nothing moved and Try again."
        source="@bluechip/ui/bluechip/outcome"
        usedIn={["stocks", "intents", "funding", "agents", "assistant"]}
      >
        <StateSwitch
          states={[
            {
              label: "Sending",
              render: () => (
                <InContext frame="sheet">
                  <TradeProgress stock={NVIDIA} end="sending" />
                </InContext>
              )
            },
            {
              label: "Filled",
              render: () => (
                <InContext frame="sheet">
                  <TradeProgress stock={NVIDIA} end="filled" />
                </InContext>
              )
            },
            {
              label: "Didn't go through",
              render: () => (
                <InContext frame="sheet">
                  <TradeProgress stock={NVIDIA} end="failed" />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="In place of the trade box once a trade is sent. One primary action and a quiet one at most; the BaseScan link once the transaction is known."
          props={[
            ["tone", "pending, success or failure."],
            ["title", "What happened as a sentence: Buying, Bought, Your buy didn't go through."],
            ["children", "The fill's OrderPreview, then an OutcomeLink."]
          ]}
          copy={["\"Base didn't take it. Nothing was bought. Your cash is where it was.\""]}
        />
      </KitSection>

      <KitSection
        name="Trade receipt"
        purpose="A filled trade's receipt: what moved, who sent it and when, the shares, the price a share and the total, with its transaction on BaseScan."
        source="@bluechip/ui/bluechip/trade-receipt"
        usedIn={["intents"]}
      >
        <StateSwitch
          states={[
            {
              label: "Yours",
              render: () => (
                <InContext frame="sheet">
                  <TradeReceipt
                    side="buy"
                    symbol="NVDA"
                    name="Nvidia"
                    shares={0.82141}
                    price={182.61}
                    total={150}
                    by="You"
                    when="Today at 15:42"
                    txUrl="#trade-receipt"
                  />
                </InContext>
              )
            },
            {
              label: "An agent's sale",
              render: () => (
                <InContext frame="sheet">
                  <TradeReceipt
                    side="sell"
                    symbol="TSLA"
                    name="Tesla"
                    shares={0.5}
                    price={401.55}
                    total={200.78}
                    by="Steady Growth"
                    when="Yesterday at 16:02"
                    txUrl="#trade-receipt"
                  />
                </InContext>
              )
            },
            {
              label: "Without its heading",
              render: () => (
                <InContext frame="sheet">
                  <TradeReceipt
                    side="buy"
                    symbol="NVDA"
                    name="Nvidia"
                    shares={0.82141}
                    price={182.61}
                    total={150}
                    by="You"
                    when="Today at 15:42"
                    header={false}
                  />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Where a filled trade is looked back on (an approval's or an agent's trade, once filled). Turn its heading off where the sheet's title already says what moved, who and when."
          copy={["\"Today at 09:41\", \"Yesterday at 16:02\", \"On 21 Nov at 10:00\"."]}
        />
      </KitSection>
    </>
  )
}
