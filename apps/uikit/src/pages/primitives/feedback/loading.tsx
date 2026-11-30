import { HoldingRow } from "@bluechip/ui/bluechip/holding-row"
import { Button } from "@bluechip/ui/components/button"
import { Empty, EmptyContent, EmptyDescription, EmptyMedia, EmptyTitle } from "@bluechip/ui/components/empty"
import { Progress, ProgressRing } from "@bluechip/ui/components/progress"
import { Skeleton, SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Spinner } from "@bluechip/ui/components/spinner"
import { Icon } from "@bluechip/ui/icons/icon"
import { useId } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

interface Holding {
  readonly id: string
  readonly symbol: string
  readonly name: string
  readonly shares: number
  readonly value: number
  readonly weight: number
  readonly change: number
}

const HOLDINGS: ReadonlyArray<Holding> = [
  { id: "nvda", symbol: "NVDA", name: "Nvidia", shares: 12.4, value: 2249.61, weight: 21.5, change: 1.86 },
  { id: "aapl", symbol: "AAPL", name: "Apple", shares: 8, value: 1929.44, weight: 18.5, change: -0.6 },
  { id: "msft", symbol: "MSFT", name: "Microsoft", shares: 3.2, value: 1457.92, weight: 13.9, change: 0.9 }
]
// What a holding looks like before any have loaded: real lengths, never shown as text.
const SAMPLE: ReadonlyArray<Holding> = HOLDINGS.map((holding, index) => ({ ...holding, id: `sample-${index}` }))

function Holdings({ rows }: { readonly rows: ReadonlyArray<Holding> | null }) {
  return (
    <InContext frame="phone">
      <div className="overflow-hidden rounded-lg bg-white shadow-e2">
        <Skeleton data={rows} sample={SAMPLE} label="Loading your holdings">
          {(loaded: ReadonlyArray<Holding>) =>
            loaded.map((row) => (
              <HoldingRow
                key={row.id}
                symbol={row.symbol}
                name={row.name}
                shares={row.shares}
                value={row.value}
                weight={row.weight}
                change={row.change}
              />
            ))}
        </Skeleton>
      </div>
    </InContext>
  )
}

export function SkeletonSection() {
  return (
    <KitSection
      name="Skeleton"
      purpose="The shape of what's loading, measured from the real content, so nothing moves when it lands."
      source="@bluechip/ui/components/skeleton"
      usedIn={["activity", "agents", "assistant", "audit", "automations", "home", "intents", "portfolio", "stocks"]}
    >
      <StateSwitch
        states={[
          { label: "Loading", render: () => <Holdings rows={null} /> },
          { label: "Loaded", render: () => <Holdings rows={HOLDINGS} /> },
          {
            label: "Block",
            render: () => (
              <InContext frame="phone">
                <div aria-busy className="grid gap-2">
                  <b className="text-title-2 font-semibold">Good morning</b>
                  <SkeletonBlock className="h-[1lh] w-64 max-w-full text-body-sm" />
                </div>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="Every first load. Wrap what you'd render with a sample of the same shape; a SkeletonBlock only for a shape no content stands for (a line of text still on its way)."
        props={[
          ["data, sample, children", "Loads while data is null, drawn from sample, then renders children(data)."],
          ["loading", "Toggles it over plain children instead."],
          ["label", "What screen readers hear while it loads."]
        ]}
      />
    </KitSection>
  )
}

export function SpinnerSection() {
  return (
    <KitSection
      name="Spinner"
      purpose="Something is working and will be done in a moment: inside the button you pressed, or beside a line that says what's happening."
      source="@bluechip/ui/components/spinner"
      usedIn={["agents", "assistant", "automations", "intents", "stocks"]}
    >
      <InContext frame="sheet" className="grid gap-4">
        <p className="flex items-center gap-2 text-label-sm text-g-600">
          <Spinner size={14} />Checking it against the agent's limits…
        </p>
        <Button disabled aria-busy>
          <Spinner size={16} />Buy with Face ID
        </Button>
      </InContext>
      <UsageNote
        when="Waits of a few seconds where the shape of the result isn't known. A Button with loading draws its own. A first load is a Skeleton."
        props={[["size", "14 beside text, 16 in buttons."], ["label", "Its name, when no text says what's happening."]]}
        copy={[
          "The line beside it says what's happening, with an ellipsis: “Checking it against the agent's limits…”."
        ]}
      />
    </KitSection>
  )
}

export function ProgressSection() {
  const id = useId()

  return (
    <KitSection
      name="Progress"
      purpose="How far along something is, as a bar or a ring. Not used in the web app yet: an agent's usage has its own meters."
      source="@bluechip/ui/components/progress"
      usedIn={[]}
    >
      <StateSwitch
        states={[
          { label: "Partway", value: 72, variant: "default" as const, detail: "$180 of $250" },
          { label: "Near the end", value: 95, variant: "warning" as const, detail: "$238 of $250" },
          { label: "Done", value: 100, variant: "success" as const, detail: "$250 of $250" },
          { label: "Unknown", value: null, variant: "default" as const, detail: "Waiting for Base" }
        ].map(({ label, value, variant, detail }) => ({
          label,
          render: () => (
            <InContext frame="sheet" className="grid gap-2">
              <div className="flex items-center justify-between gap-3">
                <span id={id} className="text-[13.5px] font-[550]">Spent today</span>
                <span className="text-label-sm text-g-500 tabular-nums">{detail}</span>
              </div>
              <div className="flex items-center gap-3">
                <Progress value={value} variant={variant} aria-labelledby={id} className="flex-1" />
                <ProgressRing value={value} variant={variant} aria-labelledby={id} />
              </div>
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="A known amount done out of a total. Null value is indeterminate, for a wait with no end you can show."
        props={[["value", "0 to 100, or null."], ["variant", "default, warning near a limit, success when done."]]}
      />
    </KitSection>
  )
}

export function EmptySection() {
  return (
    <KitSection
      name="Empty"
      purpose="Nothing here, why, and the one thing to do next. The web app's IllustratedEmpty puts an illustration in it; LoadProblem uses it to say a view didn't load."
      source="@bluechip/ui/components/empty"
      usedIn={["shared IllustratedEmpty and LoadProblem: activity, agents, assistant, automations"]}
    >
      <StateSwitch
        states={[
          {
            label: "Didn't load",
            render: () => (
              <InContext frame="phone">
                <Empty size="sm">
                  <EmptyDescription>
                    We couldn't load your activity. Check your connection and try again. Your money is safe, only this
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
          },
          {
            label: "With an icon",
            render: () => (
              <InContext frame="phone">
                <Empty variant="outline" size="sm">
                  <EmptyMedia>
                    <Icon name="approvals" size={18} />
                  </EmptyMedia>
                  <EmptyTitle>Nothing to approve</EmptyTitle>
                  <EmptyDescription>When an agent needs you, its trade waits here.</EmptyDescription>
                </Empty>
              </InContext>
            )
          },
          {
            label: "Plain",
            render: () => (
              <InContext frame="phone">
                <div className="rounded-lg bg-white p-2 shadow-e1">
                  <Empty variant="plain" size="sm">
                    <EmptyTitle>No trades match</EmptyTitle>
                    <EmptyDescription>Try another stock, or clear the search.</EmptyDescription>
                  </Empty>
                </div>
              </InContext>
            )
          }
        ]}
      />
      <UsageNote
        when="A list or a view with nothing in it yet, or one that didn't load. The illustrated ones are on the States page."
        props={[
          ["variant", "default (a card), outline (a slot waiting to fill), plain (inside another surface)."],
          ["size", "sm in lists and popovers, md for a page."],
          [
            "EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent",
            "Art or an icon, the title, why, then the way to start."
          ]
        ]}
        copy={["Say what will appear, not that something is missing: “When an agent needs you, its trade waits here.”"]}
      />
    </KitSection>
  )
}
