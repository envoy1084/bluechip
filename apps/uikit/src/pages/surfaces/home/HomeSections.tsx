// Home's parts: the headline, the money card, what needs you, the first steps, what's coming up and what moved.
import { MoneyCard } from "@bluechip/ui/bluechip/portfolio-summary"
import { Button } from "@bluechip/ui/components/button"
import { toast } from "@bluechip/ui/components/toast"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { ComingUpCard, MoversCard } from "./ComingUp.tsx"
import { DRAFT_STEPS, IDLE_CASH, MOVERS, NEEDS, STARTING_STEPS, UPCOMING, WATCHING, WELCOME_STEPS } from "./examples.ts"
import { GettingStarted } from "./GettingStarted.tsx"
import { Headline, HomeMoneyCard } from "./Headline.tsx"
import { NeedsYou } from "./NeedsYou.tsx"

/** The money card with a button that moves the price, so its value rolls. */
function MovingMoneyCard() {
  const [moved, setMoved] = useState(0)
  return (
    <div className="grid gap-3">
      <InContext>
        <HomeMoneyCard moved={moved} />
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

export function HomeSections() {
  return (
    <>
      <KitSection
        name="Headline"
        purpose="The day, a greeting and the market."
        source="apps/web features/home/components/Headline.tsx"
        usedIn={["home"]}
      >
        <StateSwitch
          states={[
            {
              label: "Market known",
              render: () => (
                <InContext>
                  <Headline />
                </InContext>
              )
            },
            {
              label: "Market loading",
              render: () => (
                <InContext>
                  <Headline marketLoading />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote when="Copy" copy={["Good morning before noon, Good afternoon until 6 pm, then Good evening."]} />
      </KitSection>

      <KitSection
        name="Money card"
        purpose="Your money, today's move and what it's in."
        source="@bluechip/ui/bluechip/portfolio-summary"
        usedIn={["home", "portfolio"]}
      >
        <StateSwitch
          states={[
            { label: "Loaded", render: () => <MovingMoneyCard /> },
            {
              label: "Loading",
              render: () => (
                <InContext>
                  <MoneyCard state="loading" />
                </InContext>
              )
            },
            {
              label: "Didn't load",
              render: () => (
                <InContext>
                  <MoneyCard state="error" onRetry={() => toast("Trying again")} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Props"
          props={[
            ["value", "Holdings plus cash; rolls to each new price."],
            ["dayChange, dayChangePercent", "Today's move."],
            ["aside", "The week's sparkline on home, profit in all on the portfolio."],
            ["children", "The mix strip and cash line on home."]
          ]}
        />
      </KitSection>

      <KitSection
        name="Needs you"
        purpose="What needs you, most pressing first."
        source="apps/web features/home/components/NeedsYou.tsx"
        usedIn={["home"]}
      >
        <StateSwitch
          states={[
            {
              label: "Several",
              render: () => (
                <InContext>
                  <NeedsYou needs={NEEDS} />
                </InContext>
              )
            },
            {
              label: "Idle cash",
              render: () => (
                <InContext>
                  <NeedsYou needs={[IDLE_CASH]} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Copy"
          copy={[
            "The title says the fact: \"2 trades wait for your approval\".",
            "One short button: Review, Renew.",
            "A suggestion (a recovery key, idle cash, a name) has a close button that hides it for good."
          ]}
        />
      </KitSection>

      <KitSection
        name="Getting started"
        purpose="Three first steps, ticked as you do them."
        source="apps/web features/home/components/GettingStarted.tsx"
        usedIn={["home"]}
      >
        <StateSwitch
          states={[
            {
              label: "Welcome",
              render: () => (
                <InContext>
                  <GettingStarted steps={WELCOME_STEPS} welcome />
                </InContext>
              )
            },
            {
              label: "A draft to finish",
              render: () => (
                <InContext>
                  <GettingStarted steps={DRAFT_STEPS} welcome={false} />
                </InContext>
              )
            },
            {
              label: "One left",
              render: () => (
                <InContext>
                  <GettingStarted steps={STARTING_STEPS} welcome={false} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote when="When it shows" copy={["Welcome while there's no money and no agent.", "Then for 30 days."]} />
      </KitSection>

      <KitSection
        name="Coming up"
        purpose="The week's runs and rules ending, soonest first."
        source="apps/web features/home/components/ComingUpCard.tsx"
        usedIn={["home"]}
      >
        <StateSwitch
          states={[
            {
              label: "Runs and watches",
              render: () => (
                <InContext>
                  <ComingUpCard upcoming={UPCOMING} watching={WATCHING} />
                </InContext>
              )
            },
            {
              label: "Only watches",
              render: () => (
                <InContext>
                  <ComingUpCard upcoming={[]} watching={WATCHING} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote when="Copy" copy={["\"Today, 16:30\", \"Tomorrow, 14:35\", then the date."]} />
      </KitSection>

      <KitSection
        name="Moving today"
        purpose="The three holdings that moved most today."
        source="@bluechip/ui/bluechip/stock-row"
        usedIn={["home"]}
      >
        <InContext>
          <MoversCard movers={MOVERS} />
        </InContext>
        <UsageNote
          when="Copy"
          copy={[
            "\"$3,903.57 held\" under the name.",
            "The move is the holding's own day: what you paid today counts, so the percent and the dollars agree."
          ]}
        />
      </KitSection>
    </>
  )
}
