// The portfolio's parts one by one, each in its place, its states switched in place.
import { HoldingDetail, HoldingDetailSkeleton } from "@bluechip/ui/bluechip/holding-detail"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { stockOf } from "../money/examples.ts"
import { CashCard } from "./CashCard.tsx"
import { ContributionsCard, HoldingsCard, MixCard } from "./Holdings.tsx"
import { HistoryChart, SummaryCard } from "./Results.tsx"

const nvidia = stockOf("NVDA")

export function PortfolioSections() {
  return (
    <>
      <KitSection
        name="Summary card"
        purpose="Your money on the portfolio, on the money card home shares: what it's worth and today's move, your profit in all (realised by sales and unrealised on what you hold, FIFO) and what your trades cost."
        source="@bluechip/ui/bluechip/portfolio-summary"
        usedIn={["portfolio"]}
      >
        <StateSwitch
          states={[
            {
              label: "Loaded",
              render: () => (
                <InContext>
                  <SummaryCard />
                </InContext>
              )
            },
            {
              label: "Results loading",
              render: () => (
                <InContext>
                  <SummaryCard state="loading" />
                </InContext>
              )
            },
            {
              label: "No trades yet",
              render: () => (
                <InContext>
                  <SummaryCard state="noTrades" />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="The portfolio's first card. The value never waits for the results: they shimmer at its right until the ledger answers."
          copy={[
            "\"+$1,174.11 on $12,240.50 you paid\".",
            "\"37 trades: $18.22 in pool fees and $6.91 of slippage, plus 0.00031 ETH of gas.\""
          ]}
        />
      </KitSection>

      <KitSection
        name="Portfolio chart"
        purpose="A line over time with range tabs and a headline that follows your finger: your portfolio's value (a snapshot every 4 hours over 30 days) or its profit and loss (each day since your first trade), and a stock's price on its page."
        source="@bluechip/ui/bluechip/portfolio-chart"
        usedIn={["portfolio", "stocks", "agents"]}
      >
        <StateSwitch
          states={[
            {
              label: "Drawn",
              render: () => (
                <InContext>
                  <HistoryChart />
                </InContext>
              )
            },
            {
              label: "Loading",
              render: () => (
                <InContext>
                  <HistoryChart state="loading" />
                </InContext>
              )
            },
            {
              label: "Starts today",
              render: () => (
                <InContext>
                  <HistoryChart state="building" />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Value and Profit are one segmented toggle apart; each draws a new chart, so its range and focus start over. A range with fewer than two points isn't offered."
          props={[
            ["ranges", "Each tab's id, description and points; a range may bring its own change."],
            ["measure", "value (change in dollars and percent) or profit (signed amounts)."],
            ["loading", "A skeleton the chart's size."],
            ["height", "170 on the portfolio, 210 by default."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Holding row"
        purpose="One holding: its chip, name and shares, what it's worth, its share of your money and today's move, leading to the stock. Cash comes last, as its own row, opening Add cash."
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
          when="In the Holdings card, sorted by value, today's move or name with cash always last. Pass cap and reserve only while an agent's limits apply."
          props={[
            ["shares, value, weight", "What you hold, in shares, dollars and percent of your money."],
            ["change", "Today's move in percent, or null while it isn't known."],
            ["cap / reserve", "The most in one stock, and the cash always kept, in percent."]
          ]}
        />
      </KitSection>

      <KitSection
        name="By stock and agent"
        purpose="What each stock and each agent added to your results, biggest first: a stock's cost and worth while you hold it (or what selling it realised), an agent's trades."
        source="@bluechip/ui/bluechip/stock-row"
        usedIn={["portfolio"]}
      >
        <InContext>
          <ContributionsCard />
        </InContext>
        <UsageNote
          when="Under Holdings once the results have loaded; not shown when nothing was traded."
          copy={["\"Cost $500.00, worth $540.00\", \"Sold, realised −$41.10\".", "\"24 trades, +$286.40 realised\"."]}
        />
      </KitSection>

      <KitSection
        name="Allocation donut"
        purpose="How your money is split between stocks and cash, as a ring with its legend; targets join when an agent keeps a mix for you."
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
        <UsageNote
          when="The portfolio's right column, over Cash. Leave target out of every slice to show the mix alone."
          props={[["slices", "Each holding and cash: id, label, current share and, optionally, the target share."]]}
        />
      </KitSection>

      <KitSection
        name="Cash card"
        purpose="Cash ready to invest, the ways to add more or take it out, and your latest withdrawals with where each stands and its link to BaseScan."
        source="@bluechip/ui/bluechip/status-pill"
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
            },
            {
              label: "No cash",
              render: () => (
                <InContext>
                  <CashCard withdrawals="none" cash={0} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="The portfolio's right column. Three withdrawals show, the rest behind Show all; Withdraw is off with no cash."
          copy={["\"Mon 30 Nov, to 0x91c4…77aE\".", "Sent, On its way, Didn't go through."]}
        />
      </KitSection>

      <KitSection
        name="Holding detail"
        purpose="Your holding of one stock on its page: what it's worth at the live price, today's move, what it returned on what you paid, its share of your money and the agents that trade it."
        source="@bluechip/ui/bluechip/holding-detail"
        usedIn={["stocks"]}
      >
        <StateSwitch
          states={[
            {
              label: "With return",
              render: () => (
                <InContext>
                  <HoldingDetail
                    symbol="NVDA"
                    name={nvidia.name}
                    shares={21.4}
                    price={nvidia.price}
                    dayChangePercent={nvidia.change}
                    cost={3412.8}
                    weight={26.7}
                    cap={30}
                    agents={[{ id: "agent-steady-growth", name: "Steady Growth" }]}
                    className="w-full max-w-none"
                  />
                </InContext>
              )
            },
            {
              label: "No cost yet",
              render: () => (
                <InContext>
                  <HoldingDetail
                    symbol="NVDA"
                    name={nvidia.name}
                    shares={21.4}
                    price={nvidia.price}
                    dayChangePercent={nvidia.change}
                    weight={26.7}
                    className="w-full max-w-none"
                  />
                </InContext>
              )
            },
            {
              label: "Loading",
              render: () => (
                <InContext>
                  <HoldingDetailSkeleton />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="On a stock's page under its chart, only while you hold some. The return needs the ledger's cost; the agents and the cap come from the running agents that trade it (the cap only when one does)."
          copy={["\"27% of your money, 30% at most\".", "\"+$490.77 on $3,412.80 paid\"."]}
        />
      </KitSection>
    </>
  )
}
