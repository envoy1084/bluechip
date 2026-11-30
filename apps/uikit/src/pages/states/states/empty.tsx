import { Button } from "@bluechip/ui/components/button"
import { Empty, EmptyContent, EmptyDescription, EmptyTitle } from "@bluechip/ui/components/empty"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration, type IllustrationName } from "@bluechip/ui/illustrations/illustration"
import type { ReactNode } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

interface Nothing {
  readonly label: string
  readonly illustration: IllustrationName
  readonly size: number
  readonly title: string
  readonly description: string
  readonly action?: ReactNode
  readonly compact?: boolean
}

// The web app's empty states, as its screens say them (IllustratedEmpty and LoadProblem over Empty).
const NOTHING: ReadonlyArray<Nothing> = [
  {
    label: "No agents",
    illustration: "butterfly",
    size: 160,
    title: "No agents yet",
    description: "Start one from a template. You set its limits, and it trades only once they're locked.",
    action: (
      <>
        <Button>
          <Icon name="plus" size={16} />New agent
        </Button>
        <Button variant="secondary">
          <Icon name="chat" size={16} />Ask the assistant
        </Button>
      </>
    )
  },
  {
    label: "No activity",
    illustration: "empty-inbox",
    size: 120,
    title: "No activity yet",
    description: "Your trades, deposits and withdrawals show up here.",
    action: (
      <Button variant="secondary" size="sm">
        <Icon name="plus" size={14} />Add cash
      </Button>
    )
  },
  {
    label: "Nothing matches",
    illustration: "magnifier",
    size: 120,
    title: "No agents match",
    description: "No agent's name or stocks match \"Tesla\".",
    action: <Button variant="secondary">Show all agents</Button>
  },
  {
    label: "Nothing counted",
    illustration: "hourglass",
    size: 140,
    title: "Nothing counted yet",
    description: "Once its limits are locked on Base, what Tech picker spends and trades each day shows up here."
  },
  {
    label: "Nothing remembered",
    illustration: "notebook",
    size: 110,
    compact: true,
    title: "Nothing remembered yet",
    description: "Tell the assistant what matters to you, like “I never want to own Tesla”, and it remembers.",
    action: (
      <Button variant="secondary" size="sm">
        <Icon name="chat" size={14} />Talk to the assistant
      </Button>
    )
  }
]

export function NothingYetSection() {
  return (
    <KitSection
      name="Nothing yet"
      purpose="An empty list says what will appear and the way to start, over one of bluechip's illustrations in moving halftone."
      source="@bluechip/ui/components/empty"
      usedIn={["activity", "agents", "assistant", "automations", "home"]}
    >
      <StateSwitch
        states={[
          ...NOTHING.map((nothing) => ({
            label: nothing.label,
            render: () => (
              <InContext frame="phone">
                <Empty size={nothing.compact === true ? "sm" : "md"}>
                  <Illustration
                    name={nothing.illustration}
                    variant="halftone"
                    size={nothing.size}
                    animate
                    className="-my-2"
                  />
                  <EmptyTitle>{nothing.title}</EmptyTitle>
                  <EmptyDescription>{nothing.description}</EmptyDescription>
                  {nothing.action === undefined ?
                    null :
                    <EmptyContent className="flex flex-wrap justify-center gap-2">{nothing.action}</EmptyContent>}
                </Empty>
              </InContext>
            )
          })),
          {
            label: "Didn't load",
            render: () => (
              <InContext frame="phone">
                <Empty size="sm">
                  <EmptyDescription>
                    We couldn't load your agents. Check your connection and try again. Your money is safe, only this
                    view didn't load.
                  </EmptyDescription>
                  <EmptyContent>
                    <Button variant="secondary" size="sm">
                      <Icon name="refresh" size={14} />Try again
                    </Button>
                  </EmptyContent>
                </Empty>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="A list or a view with nothing in it yet, nothing matching, or that didn't load. The web app's IllustratedEmpty and LoadProblem are these, built from Empty and Illustration."
        props={[
          ["Illustration", "Halftone, 110 to 160 px, animated (still under reduced motion)."],
          ["Empty size", "md on a page, sm in a panel or a popover."]
        ]}
        copy={[
          "The title says what isn't here yet (“No agents yet”), the line what will be and how.",
          "A load problem says your money is safe when the view is about money."
        ]}
      />
    </KitSection>
  )
}
