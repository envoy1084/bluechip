// The portfolio's parts: the summary, the chart, your holdings and what each added, your mix and your cash.
import { LoadProblem } from "@bluechip/ui/bluechip/load-problem"
import { Button } from "@bluechip/ui/components/button"
import { toast } from "@bluechip/ui/components/toast"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { CashCard } from "./CashCard.tsx"
import { ContributionsCard, HoldingsCard, MixCard } from "./Holdings.tsx"
import { YourMoneyCard } from "./Results.tsx"

/** Your money with a button that moves the price, so its value and today's move roll. */
function MovingMoney() {
  const [moved, setMoved] = useState(0)
  return (
    <div className="grid gap-3">
      <InContext>
        <YourMoneyCard moved={moved} />
      </InContext>
      <Button
        variant="secondary"
        size="sm"
        className="justify-self-start"
        onClick={() => setMoved(moved + (Math.random() - 0.45) * 240)}
      >
        <Icon name="refresh" size={14} />New price
      </Button>
    </div>
  )
}

export function PortfolioSections() {
  return (
    <>
      <KitSection
        name="Your money"
        purpose="What it's worth today and over time, or its profit."
        source="@bluechip/ui/bluechip/portfolio-chart"
        usedIn={["portfolio"]}
      >
        <StateSwitch
          states={[
            { label: "Loaded", render: () => <MovingMoney /> },
            {
              label: "Chart loading",
              render: () => (
                <InContext>
                  <YourMoneyCard state="chartLoading" />
                </InContext>
              )
            },
            {
              label: "Chart starts today",
              render: () => (
                <InContext>
                  <YourMoneyCard state="building" />
                </InContext>
              )
            },
            {
              label: "Didn't load",
              render: () => (
                <InContext>
                  <LoadProblem what="your portfolio" safe variant="card" onRetry={() => toast("Trying again")} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Props"
          props={[
            ["ranges", "Today (with today's move), the week and the month; profit's past 30 days and all."],
            ["measure", "value (dollars and percent) or profit (signed amounts)."],
            ["height", "170 on the portfolio, 210 by default."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Holding row"
        purpose="One holding, its worth and share of your money."
        source="@bluechip/ui/bluechip/holding-row"
        usedIn={["portfolio"]}
      >
        <StateSwitch
          states={[
            {
              label: "Holdings",
              render: () => (
                <InContext>
                  <HoldingsCard />
                </InContext>
              )
            },
            {
              label: "Under an agent's limits",
              render: () => (
                <InContext>
                  <HoldingsCard cap={30} reserve={10} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Props"
          props={[
            ["shares, value, weight", "What you hold, in shares, dollars and percent."],
            ["change", "Today's move in percent, or null."],
            ["cap / reserve", "Only while an agent's limits apply."]
          ]}
        />
      </KitSection>

      <KitSection
        name="By stock and agent"
        purpose="What each stock and agent added, biggest first."
        source="@bluechip/ui/bluechip/stock-row"
        usedIn={["portfolio"]}
      >
        <InContext>
          <ContributionsCard />
        </InContext>
        <UsageNote
          when="Copy"
          copy={["\"Cost $500.00, worth $540.00\", \"Sold, realised −$41.10\".", "\"24 trades, +$286.40 realised\"."]}
        />
      </KitSection>

      <KitSection
        name="Allocation donut"
        purpose="Stocks and cash as a ring, with targets."
        source="@bluechip/ui/bluechip/allocation-donut"
        usedIn={["portfolio"]}
      >
        <StateSwitch
          states={[
            {
              label: "Your mix",
              render: () => (
                <InContext>
                  <MixCard />
                </InContext>
              )
            },
            {
              label: "With targets",
              render: () => (
                <InContext>
                  <MixCard targets />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote when="Props" props={[["slices", "id, label, current share, and an optional target."]]} />
      </KitSection>

      <KitSection
        name="Cash card"
        purpose="Cash to invest, and your latest withdrawals."
        source="apps/web features/portfolio/components/CashCard.tsx"
        usedIn={["portfolio"]}
      >
        <StateSwitch
          states={[
            {
              label: "Withdrawals",
              render: () => (
                <InContext>
                  <CashCard />
                </InContext>
              )
            },
            {
              label: "None yet",
              render: () => (
                <InContext>
                  <CashCard withdrawals="none" />
                </InContext>
              )
            },
            {
              label: "Loading",
              render: () => (
                <InContext>
                  <CashCard withdrawals="loading" />
                </InContext>
              )
            },
            {
              label: "Didn't load",
              render: () => (
                <InContext>
                  <CashCard withdrawals="failed" />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote when="Copy" copy={["\"Mon 30 Nov, to 0x91c4…77aE\".", "Sent, On its way, Didn't go through."]} />
      </KitSection>
    </>
  )
}
