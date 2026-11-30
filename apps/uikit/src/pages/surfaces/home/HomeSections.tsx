// Home's parts one by one, each in its place on the page, its states switched in place.
import { MoneyCardSkeleton } from "@bluechip/ui/bluechip/portfolio-summary"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { LoadProblem } from "../money/AppScreen.tsx"
import { ComingUpCard, MoversCard } from "./ComingUp.tsx"
import { IDLE_CASH, LAST_STEP, MOVERS, NEEDS, STARTING_STEPS, UPCOMING, WATCHING, WELCOME_STEPS } from "./examples.ts"
import { GettingStarted } from "./GettingStarted.tsx"
import { Headline, HomeMoneyCard } from "./Headline.tsx"
import { NeedsYou } from "./NeedsYou.tsx"

export function HomeSections() {
  return (
    <>
      <KitSection
        name="Headline"
        purpose="The top of home: today's date, a greeting by the time of day with your first name, and where the US market stands in a sentence, in your own time."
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
        <UsageNote
          when="Once, at the top of home. The market line is held open while it loads, so nothing under it moves when it lands."
          copy={[
            "\"Good morning\" before noon, \"Good afternoon\" until 6 pm, then \"Good evening\".",
            "Times say \"your time\" once: \"closes at 21:00 your time\"."
          ]}
        />
      </KitSection>

      <KitSection
        name="Money card"
        purpose="Your money wherever it's the headline: what it's worth (rolling to each new price), today's move, something at its right and the page's own detail under it. On home: the week's sparkline and your cash with Add cash."
        source="@bluechip/ui/bluechip/portfolio-summary"
        usedIn={["home", "portfolio"]}
      >
        <StateSwitch
          states={[
            {
              label: "Loaded",
              render: () => (
                <InContext>
                  <HomeMoneyCard />
                </InContext>
              )
            },
            {
              label: "Loading",
              render: () => (
                <InContext>
                  <MoneyCardSkeleton />
                </InContext>
              )
            },
            {
              label: "Didn't load",
              render: () => (
                <InContext>
                  <LoadProblem what="your money" safe variant="card" />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Use MoneyCard for your money as a page's first card; MoneyCardSkeleton while it loads, line for line, so the page under it never moves. A failed read says your money is safe and offers Try again."
          props={[
            ["value", "Holdings plus cash, in dollars."],
            ["dayChange, dayChangePercent", "Today's move, in dollars and percent."],
            ["aside", "At the value's right: the week's sparkline on home, the profit in all on the portfolio."],
            ["children", "Under it: the cash line on home, the results' breakdown on the portfolio."]
          ]}
          copy={["\"$1,497.64 in cash to invest\", then Add cash."]}
        />
      </KitSection>

      <KitSection
        name="Needs you"
        purpose="What needs you, one line each with its way to act, the most pressing first: a recovery under way, trades waiting for your approval, automations that need a look, agents' rules ending, cash sitting idle, a missing recovery key."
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
              label: "Urgent only",
              render: () => (
                <InContext>
                  <NeedsYou needs={NEEDS.slice(0, 1)} />
                </InContext>
              )
            },
            {
              label: "A note",
              render: () => (
                <InContext>
                  <NeedsYou needs={[IDLE_CASH]} />
                </InContext>
              )
            },
            {
              label: "Nothing",
              render: () => (
                <InContext>
                  <p className="text-body-sm text-g-500">Nothing needs you, so the section isn't there at all.</p>
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Home only, after everything it reads has loaded, so it lands once and whole. Urgent lines are red, warnings amber, notes grey; an urgent or warning line's button is secondary, a note's is ghost."
          copy={[
            "The title says the fact: \"2 trades wait for your approval\".",
            "The line under it says what to know next: \"From Steady Growth. The first expires in 3 h.\"",
            "One short button: Review, Renew, Finish, Add key."
          ]}
        />
      </KitSection>

      <KitSection
        name="Getting started"
        purpose="Five first steps, ticked from what you've really done, with how many are done and the next one's button. With nothing yet it's the welcome, with a butterfly and the way to ask the assistant."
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
              label: "Two left",
              render: () => (
                <InContext>
                  <GettingStarted steps={STARTING_STEPS} welcome={false} />
                </InContext>
              )
            },
            {
              label: "One left",
              render: () => (
                <InContext>
                  <GettingStarted steps={LAST_STEP} welcome={false} />
                </InContext>
              )
            }
          ]}
        />
        <UsageNote
          when="Welcome takes the money card's place while there's no money and no agent; Getting started sits under what needs you for the first 30 days, or until cash, an agent and its first trade are in."
          copy={[
            "\"3 of 5 done. Each step takes a minute or two.\"",
            "Only the next step shows its detail and its button."
          ]}
        />
      </KitSection>

      <KitSection
        name="Coming up"
        purpose="The coming week as a short timeline: automations' next runs and agents' rules ending, soonest first, then what live automations watch."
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
        <UsageNote
          when="Home's lower left. A run's dot is dark, rules ending are amber. Five at most; nothing at all when nothing is coming."
          copy={["\"Today, 16:30\", \"Tomorrow, 14:35\", then the date.", "\"Tesla stop-loss watches prices\"."]}
        />
      </KitSection>

      <KitSection
        name="Moving today"
        purpose="The three holdings that moved most today, either way, each with what you hold and its move in dollars and percent, leading to the stock."
        source="@bluechip/ui/bluechip/stock-row"
        usedIn={["home"]}
      >
        <InContext>
          <MoversCard movers={MOVERS} />
        </InContext>
        <UsageNote
          when="Home's lower right, beside Coming up. Holdings with no price today are left out; with none left the card isn't shown."
          copy={["\"$3,903.57 held\" under the name."]}
        />
      </KitSection>
    </>
  )
}
