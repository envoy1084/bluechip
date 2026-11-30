// The portfolio as the web app lays it out (`features/portfolio/screens/PortfolioScreen.tsx`): your money and results,
// the chart, then holdings and what each added beside your mix and cash.
import { Button } from "@bluechip/ui/components/button"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"
import { KitSection } from "../../../kit/Page.tsx"
import { AppScreen, IllustratedEmpty, LoadProblem } from "../money/AppScreen.tsx"
import { ScreenSwitch } from "../money/ScreenSwitch.tsx"
import { CashCard } from "./CashCard.tsx"
import { ContributionsCard, HoldingsCard, MixCard } from "./Holdings.tsx"
import { type ChartState, HistoryChart, type ResultsState, SummaryCard } from "./Results.tsx"

function PortfolioFrame({ phone, empty = false, children }: {
  readonly phone: boolean
  readonly empty?: boolean
  readonly children: ReactNode
}) {
  return (
    <AppScreen
      title="Portfolio"
      width="wide"
      phone={phone}
      actions={
        <>
          {phone ? null : (
            <Button variant="secondary" size="sm" disabled={empty}>
              <Icon name="upload" size={14} />Withdraw
            </Button>
          )}
          <Button size="sm">
            <Icon name="plus" size={14} />Add cash
          </Button>
        </>
      }
    >
      {children}
    </AppScreen>
  )
}

const loaded = (results: ResultsState, chart: ChartState) => (phone: boolean) => (
  <PortfolioFrame phone={phone}>
    <div className="grid gap-4">
      <SummaryCard state={results} />
      <HistoryChart state={chart} />
      <div className={cn("grid items-start gap-4", !phone && "grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]")}>
        <div className="grid min-w-0 content-start gap-4">
          <HoldingsCard />
          {results === "loaded" ? <ContributionsCard /> : null}
        </div>
        <div className="grid min-w-0 content-start gap-4">
          <MixCard />
          <CashCard withdrawals={results === "noTrades" ? "none" : "some"} />
        </div>
      </div>
    </div>
  </PortfolioFrame>
)

export function PortfolioScreenSection() {
  return (
    <KitSection
      name="Screen"
      purpose="Everything you have: your money with its profit in all, the chart of its value or profit, what you own (sortable), what each stock and agent added, your mix and your cash with its withdrawals."
      source="apps/web features/portfolio/screens/PortfolioScreen.tsx"
      usedIn={["portfolio"]}
    >
      <ScreenSwitch
        states={[
          { label: "Loaded", render: loaded("loaded", "drawn") },
          { label: "Results loading", render: loaded("loading", "loading") },
          { label: "First day", render: loaded("noTrades", "building") },
          {
            label: "No stocks yet",
            render: (phone) => (
              <PortfolioFrame phone={phone} empty>
                <IllustratedEmpty
                  illustration="seedling"
                  title="No stocks yet"
                  action={
                    <>
                      <Button>
                        <Icon name="plus" size={16} />Add cash
                      </Button>
                      <Button variant="ghost">See stocks</Button>
                    </>
                  }
                >
                  Add cash, then buy a stock you like. Your chart starts with your first deposit.
                </IllustratedEmpty>
              </PortfolioFrame>
            )
          },
          {
            label: "Loading",
            render: (phone) => (
              <PortfolioFrame phone={phone} empty>
                <div aria-busy className="grid gap-4">
                  <SkeletonBlock className="h-64 w-full" />
                  <SkeletonBlock className="h-48 w-full" />
                </div>
              </PortfolioFrame>
            )
          },
          {
            label: "Didn't load",
            render: (phone) => (
              <PortfolioFrame phone={phone} empty>
                <LoadProblem what="your portfolio" safe variant="card" />
              </PortfolioFrame>
            )
          }
        ]}
      />
    </KitSection>
  )
}
