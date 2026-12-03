// Trading: the trade box, the quote's order preview, a sent trade's outcome and a filled trade's receipt.
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { RouteBreakdown } from "@bluechip/ui/bluechip/route-breakdown"
import { TradeReceipt } from "@bluechip/ui/bluechip/trade-receipt"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { toast } from "@bluechip/ui/components/toast"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { NVIDIA_ROUTE } from "../money/examples.ts"
import { NVIDIA } from "./examples.ts"
import { TradeBox, type TradeScenario } from "./TradeBox.tsx"
import { QuoteSummary, QuoteSummarySkeleton, type TradeEnd, TradeProgress } from "./TradeFacts.tsx"

// Example: Nvidia with Chainlink's price 1.4% under the market's, so the box warns before signing.
const apart = { ...NVIDIA, chainlink: 179.88 }

const SCENARIOS: ReadonlyArray<readonly [label: string, scenario: TradeScenario]> = [
  ["Quoted", "quoted"],
  ["Empty", "empty"],
  ["Over your cash", "overCash"],
  ["No cash", "noCash"],
  ["Quote failed", "quoteFailed"],
  ["Prices apart", "apart"],
  ["Paused", "paused"],
  ["Can't trade", "notTradable"]
]

/** A sent trade at `start`; Try again sends it once more, and it fills. */
function Progress({ start }: { readonly start: TradeEnd }) {
  const [end, setEnd] = useState(start)
  return (
    <InContext frame="sheet">
      <TradeProgress
        stock={NVIDIA}
        end={end}
        onNext={() => {
          if (end !== "failed") return toast("Opens the trade box")
          setEnd("sending")
          setTimeout(() => setEnd("filled"), 1600)
        }}
      />
    </InContext>
  )
}

const receipt = {
  side: "buy",
  symbol: "NVDA",
  name: "Nvidia",
  shares: 0.82141,
  price: 182.61,
  total: 150,
  by: "You",
  when: "Today at 15:42",
  txUrl: "#trade-receipt"
} as const

export function TradeSections() {
  return (
    <>
      <KitSection
        name="Trade box"
        purpose="Buy or sell one stock with Face ID."
        source="apps/web features/stocks/components/QuoteBox.tsx"
        usedIn={["stocks"]}
      >
        <StateSwitch
          states={[
            ...SCENARIOS.map(([label, scenario]) => ({
              label,
              render: () => (
                <InContext frame="sheet" className="p-0 shadow-none">
                  <TradeBox stock={scenario === "apart" ? apart : NVIDIA} scenario={scenario} />
                </InContext>
              )
            })),
            {
              label: "Cash loading",
              render: () => (
                <InContext frame="sheet">
                  <div aria-busy className="grid gap-3.5">
                    <SkeletonBlock className="h-[26px] w-[110px]" />
                    <SkeletonBlock className="h-[88px] w-full" />
                    <SkeletonBlock className="h-11 w-full" />
                  </div>
                </InContext>
              )
            },
            {
              label: "Cash didn't load",
              render: () => (
                <InContext frame="sheet">
                  <LoadProblem what="your cash and shares" onRetry={() => toast("Reads them again")} size="sm" />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Copy"
          copy={["\"Enter an amount. The smallest trade is $1.\""]}
        />
      </KitSection>

      <KitSection
        name="Order preview"
        purpose="What a trade does, before you sign it."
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
          when="Props"
          props={[
            ["label", "OrderPreviewRow's words: You pay, Price, You get about."],
            ["passed", "FairPriceCheck: false when too far from Chainlink's."]
          ]}
        />
      </KitSection>

      <KitSection
        name="bluechip fee"
        purpose="bluechip's fee on a trade, the last line of its review before Face ID."
        source="@bluechip/ui/bluechip/fee-row"
        usedIn={["stocks", "agents", "approvals", "assistant"]}
      >
        <StateSwitch
          states={[
            {
              label: "Routed",
              render: () => (
                <InContext frame="sheet">
                  <QuoteSummary stock={NVIDIA} />
                </InContext>
              )
            },
            {
              label: "Routing",
              render: () => (
                <InContext frame="sheet">
                  <QuoteSummary stock={NVIDIA} fee="loading" />
                </InContext>
              )
            },
            {
              label: "Rate only",
              render: () => (
                <InContext frame="sheet">
                  <QuoteSummary stock={NVIDIA} fee="rate" />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Props"
          props={[
            ["rate", "The plan's rate: 0.30% on Free, 0.15% on Plus, 0.05% on Pro."],
            ["amount", "What it takes from this trade, from the route's fee."],
            ["state", "loading while the trade is routed; rate when the route couldn't be read."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Trade progress"
        purpose="A sent trade, from the send to its end."
        source="@bluechip/ui/bluechip/outcome"
        usedIn={["stocks", "intents", "funding", "agents", "assistant"]}
      >
        <StateSwitch
          states={[
            { label: "Sending", render: () => <Progress start="sending" /> },
            { label: "Filled", render: () => <Progress start="filled" /> },
            { label: "Didn't go through", render: () => <Progress start="failed" /> }
          ]}
        />
        <UsageNote
          when="Props"
          props={[
            ["tone", "pending, success or failure."],
            ["title", "What happened: Buying, Bought, Your buy didn't go through."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Trade receipt"
        purpose="A filled trade, and how it was routed."
        source="@bluechip/ui/bluechip/trade-receipt"
        usedIn={["intents", "activity"]}
      >
        <StateSwitch
          states={[
            {
              label: "Yours",
              render: () => (
                <InContext frame="sheet" className="grid gap-3">
                  <TradeReceipt {...receipt} />
                  <RouteBreakdown {...NVIDIA_ROUTE} />
                </InContext>
              )
            },
            {
              label: "Agent's sale",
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
              label: "Route loading",
              render: () => (
                <InContext frame="sheet" className="grid gap-3">
                  <TradeReceipt {...receipt} />
                  <RouteBreakdown state="loading" />
                </InContext>
              )
            },
            {
              label: "Route failed",
              render: () => (
                <InContext frame="sheet" className="grid gap-3">
                  <TradeReceipt {...receipt} />
                  <RouteBreakdown state="error" onRetry={() => toast("Trying again")} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Props"
          props={[
            ["header", "false where the sheet's title already says it."],
            ["venues", "RouteBreakdown: each venue's mark and share; a split shows each as a bar."]
          ]}
        />
      </KitSection>
    </>
  )
}
