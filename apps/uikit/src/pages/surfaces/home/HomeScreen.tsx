// Home as the web app lays it out (`features/home/screens/HomeScreen.tsx`), in each stage someone is at.
import { MoneyCardSkeleton } from "@bluechip/ui/bluechip/portfolio-summary"
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"
import { KitSection } from "../../../kit/Page.tsx"
import { AppScreen, LoadProblem } from "../money/AppScreen.tsx"
import { ScreenSwitch } from "../money/ScreenSwitch.tsx"
import { ComingUpCard, MoversCard } from "./ComingUp.tsx"
import { IDLE_CASH, MOVERS, NEEDS, STARTING_STEPS, UPCOMING, WATCHING, WELCOME_STEPS } from "./examples.ts"
import { GettingStarted } from "./GettingStarted.tsx"
import { Headline, HomeMoneyCard } from "./Headline.tsx"
import { NeedsYou } from "./NeedsYou.tsx"

/** What's coming up and what moved, side by side from tablets up; one alone takes the row. */
function BottomPair({ phone, children }: { readonly phone: boolean; readonly children: ReactNode }) {
  return (
    <div className={cn("grid gap-[18px] empty:hidden [&>*:only-child]:col-span-full", !phone && "md:grid-cols-2")}>
      {children}
    </div>
  )
}

const settled = (phone: boolean) => (
  <AppScreen title="Home" phone={phone}>
    <Headline />
    <HomeMoneyCard phone={phone} />
    <NeedsYou needs={NEEDS} />
    <BottomPair phone={phone}>
      <ComingUpCard upcoming={UPCOMING} watching={WATCHING} />
      <MoversCard movers={MOVERS} />
    </BottomPair>
  </AppScreen>
)

const starting = (phone: boolean) => (
  <AppScreen title="Home" phone={phone}>
    <Headline />
    <HomeMoneyCard phone={phone} />
    <NeedsYou needs={NEEDS.filter((need) => need.key === "approvals")} />
    <GettingStarted steps={STARTING_STEPS} welcome={false} phone={phone} />
    <BottomPair phone={phone}>
      <ComingUpCard upcoming={UPCOMING.slice(0, 1)} watching={[]} />
      <MoversCard movers={MOVERS} />
    </BottomPair>
  </AppScreen>
)

export function HomeScreenSection() {
  return (
    <KitSection
      name="Screen"
      purpose="Home, shaped by where you are: the day and the market, your money (or a welcome when there's none yet), what needs you, the first steps while you're getting started, then what's coming up and moving today. Sections with nothing to say stay out."
      source="apps/web features/home/screens/HomeScreen.tsx"
      usedIn={["home"]}
    >
      <ScreenSwitch
        states={[
          { label: "Settled", render: settled },
          { label: "Getting started", render: starting },
          {
            label: "Welcome",
            render: (phone) => (
              <AppScreen title="Home" phone={phone}>
                <Headline />
                <GettingStarted steps={WELCOME_STEPS} welcome phone={phone} />
              </AppScreen>
            )
          },
          {
            label: "Idle cash",
            render: (phone) => (
              <AppScreen title="Home" phone={phone}>
                <Headline />
                <HomeMoneyCard phone={phone} />
                <NeedsYou needs={[IDLE_CASH]} />
                <BottomPair phone={phone}>
                  <MoversCard movers={MOVERS} />
                </BottomPair>
              </AppScreen>
            )
          },
          {
            label: "Loading",
            render: (phone) => (
              <AppScreen title="Home" phone={phone}>
                <Headline marketLoading />
                <MoneyCardSkeleton />
              </AppScreen>
            )
          },
          {
            label: "Didn't load",
            render: (phone) => (
              <AppScreen title="Home" phone={phone}>
                <Headline />
                <LoadProblem what="your money" safe variant="card" />
              </AppScreen>
            )
          }
        ]}
      />
      <p className="text-label-sm text-g-500">
        Not drawn here: your agents' tiles under what needs you, and the mix strip with its legend in the money card.
        Those components have their own sections in the kit.
      </p>
    </KitSection>
  )
}
