// The landing's middle: the four agents with a feed of them at work, and automations as a sentence
// (`AgentsShowcase`, `ActivityFeed`, `Automations` in the web's landing feature).
import { ActivityItem, type ActivityKind } from "@bluechip/ui/bluechip/activity-item"
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { AGENT_TEMPLATES } from "@bluechip/ui/bluechip/template-picker"
import { TickerChip } from "@bluechip/ui/bluechip/ticker-chip"
import { Illustration, type IllustrationName } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import { Fragment, useState } from "react"
import { SectionIntro } from "./Top.tsx"

const FEED: ReadonlyArray<
  {
    readonly kind: ActivityKind
    readonly agent?: string
    readonly title: string
    readonly detail: string
    readonly time: string
  }
> = [
  {
    kind: "trade",
    agent: "Weekly buyer",
    title: "Bought $50.00 of Microsoft",
    detail: "Its Monday buy, at Chainlink's price",
    time: "Just now"
  },
  {
    kind: "approval",
    agent: "Tech picker",
    title: "Wants to buy $250 of Apple",
    detail: "Over its largest trade, so it asks you",
    time: "4 min ago"
  },
  {
    kind: "trade",
    agent: "Rebalancer",
    title: "Sold $73.61 of Nvidia",
    detail: "Back toward your target mix",
    time: "26 min ago"
  },
  {
    kind: "blocked",
    agent: "Tech picker",
    title: "Your limit stopped a trade",
    detail: "$90 of Tesla would be 34% of your money, over its 30%",
    time: "1 hr ago"
  }
]

/** A feed of what agents do; on the site a new line arrives every few seconds. */
function ActivityFeed() {
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-e3">
      <div className="flex items-center justify-between gap-3 border-b border-g-100 px-4 py-3.5">
        <b className="text-body-sm font-semibold">Activity</b>
        <StatusPill tone="positive" dot="live">3 agents trading</StatusPill>
      </div>
      <ul aria-label="Example activity" className="grid">
        {FEED.map((line) => (
          <ActivityItem
            key={line.title}
            kind={line.kind}
            {...(line.agent === undefined ? {} : { agentId: line.agent })}
            title={line.title}
            time={line.time}
          >
            {line.detail}
          </ActivityItem>
        ))}
      </ul>
    </div>
  )
}

export function AgentsShowcase() {
  return (
    <section aria-label="Agents" className="bg-white px-4 py-20 sm:px-6">
      <div className="mx-auto grid max-w-[1200px] gap-12">
        <SectionIntro kicker="Agents" title="Four agents to start from" />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <ul className="grid gap-4 sm:grid-cols-2">
            {AGENT_TEMPLATES.map((template) => (
              <li key={template.name} className="grid">
                <div className="group grid grid-cols-[96px_minmax(0,1fr)] items-center gap-4 rounded-2xl bg-white p-4 shadow-e2 transition-[translate,box-shadow] duration-slow ease-brand hover:-translate-y-1 hover:shadow-e3">
                  <span className="grid size-24 place-items-center rounded-[20px] bg-[radial-gradient(circle_at_50%_55%,var(--color-blue-50),var(--color-g-50))]">
                    <Illustration name={template.illustration} size={60} aria-hidden />
                  </span>
                  <span className="grid content-center justify-items-start gap-1.5">
                    <b className="text-body font-semibold">{template.label}</b>
                    <span className="text-label text-g-600">{template.promise}</span>
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-caption font-semibold text-blue">
                      {template.rule}
                    </span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <ActivityFeed />
        </div>
      </div>
    </section>
  )
}

type Part = "trigger" | "condition" | "action"

const EXAMPLES: ReadonlyArray<{
  readonly title: string
  readonly art: IllustrationName
  readonly parts: Readonly<Record<Part, { readonly text: string; readonly symbol?: string }>>
  readonly outcome: readonly [StatusTone, string]
}> = [
  {
    title: "Price move",
    art: "price-move",
    parts: {
      trigger: { text: "Nvidia falls 5% from its close", symbol: "NVDA" },
      condition: { text: "the market is open" },
      action: { text: "buy $100 of Nvidia" }
    },
    outcome: ["positive", "Bought $100.00 of Nvidia"]
  },
  {
    title: "On a schedule",
    art: "calendar",
    parts: {
      trigger: { text: "it's Monday at 9:30" },
      condition: { text: "prices are fresh" },
      action: { text: "buy $50 of Microsoft" }
    },
    outcome: ["positive", "Bought $50.00 of Microsoft"]
  },
  {
    title: "News",
    art: "newspaper",
    parts: {
      trigger: { text: "Tesla is in the news", symbol: "TSLA" },
      condition: { text: "a model judges it materially negative" },
      action: { text: "ask me before selling Tesla" }
    },
    outcome: ["pending", "Waiting for your Face ID"]
  },
  {
    title: "Portfolio level",
    art: "pie",
    parts: {
      trigger: { text: "cash falls under 10% of my money" },
      condition: { text: "it's a weekday" },
      action: { text: "tell me" }
    },
    outcome: ["info", "Sent you a message"]
  }
]

const PARTS: ReadonlyArray<readonly [Part, string]> = [["trigger", "When"], ["condition", "if"], ["action", "then"]]

const TONE: Readonly<Record<Part, { readonly word: string; readonly mark: string }>> = {
  trigger: { word: "text-blue", mark: "bg-blue-100" },
  condition: { word: "text-[#9a6a00]", mark: "bg-yellow-soft" },
  action: { word: "text-gain", mark: "bg-gain-line" }
}

/** Automations as the sentence the editor writes: When, if, then, each in its colour; a trigger picks the example. */
export function Automations() {
  const [index, setIndex] = useState(0)
  const example = EXAMPLES[index] ?? EXAMPLES[0]!

  return (
    <section aria-label="Automations" className="bg-white px-4 py-20 sm:px-6">
      <div className="mx-auto grid max-w-[1200px] gap-12">
        <SectionIntro kicker="Automations" title="Say when. It does the rest." />
        <div className="grid overflow-hidden rounded-[28px] bg-white shadow-e3 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          <div className="grid min-h-[240px] place-items-center bg-[radial-gradient(circle_at_50%_50%,var(--color-blue-50),var(--color-g-50)_75%)] lg:min-h-[420px]">
            <Illustration key={example.art} name={example.art} variant="halftone" size={240} animate aria-hidden />
          </div>
          <div className="grid content-between gap-8 p-6 sm:p-10">
            <p className="text-[clamp(26px,3.6vw,44px)] leading-[1.28] font-semibold tracking-[-0.035em] text-pretty">
              {PARTS.map(([part, word]) => (
                <Fragment key={part}>
                  <span className={TONE[part].word}>{word}</span>{" "}
                  <span
                    className={cn("rounded-[.18em] px-[.08em] text-ink [box-decoration-break:clone]", TONE[part].mark)}
                  >
                    {example.parts[part].symbol === undefined ?
                      null :
                      (
                        <TickerChip
                          symbol={example.parts[part].symbol}
                          size="lg"
                          className="relative -top-[.08em] mr-2 ml-0.5 align-middle"
                        />
                      )}
                    {example.parts[part].text}
                  </span>
                  {part === "action" ? "." : ", "}
                </Fragment>
              ))}
            </p>
            <div className="grid gap-5">
              <span>
                <StatusPill tone={example.outcome[0]} dot={example.outcome[0] === "pending" ? "live" : true}>
                  {example.outcome[1]}
                </StatusPill>
              </span>
              <fieldset className="flex flex-wrap gap-1.5">
                <legend className="sr-only">Triggers</legend>
                {EXAMPLES.map((candidate, at) => (
                  <button
                    key={candidate.title}
                    type="button"
                    aria-pressed={at === index}
                    onClick={() => setIndex(at)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-g-50 py-1 pr-3 pl-1.5 text-label-sm font-medium text-g-700 shadow-[inset_0_0_0_1px_var(--color-g-200)] transition-colors duration-base hover:bg-white aria-pressed:bg-blue-50 aria-pressed:text-blue aria-pressed:shadow-[inset_0_0_0_1px_var(--color-info-line)]"
                  >
                    <Illustration name={candidate.art} size={20} aria-hidden />
                    {candidate.title}
                  </button>
                ))}
              </fieldset>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
