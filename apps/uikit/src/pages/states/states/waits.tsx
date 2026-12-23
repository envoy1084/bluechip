import { MarketStatus } from "@bluechip/ui/bluechip/market-status"
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
import { WaitingNote, type WaitingReason } from "@bluechip/ui/bluechip/waiting-note"
import { Button } from "@bluechip/ui/components/button"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { Halftone } from "@bluechip/ui/motion/halftone"
import type { ComponentProps } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"

// Fixed moments around a weekend, so the pill's countdowns read the same in every screenshot.
const MONDAY_OPEN = Date.UTC(2026, 11, 7, 14, 30)
const FRIDAY_CLOSE = Date.UTC(2026, 11, 4, 21, 0)
const MONDAY_PRICES = Date.UTC(2026, 11, 7, 0, 0)

function PausedBanner({ pausedFor }: { readonly pausedFor: "weekend" | "holiday" }) {
  return (
    <div className="relative h-[150px] overflow-hidden rounded-xl bg-[linear-gradient(180deg,#f3f4ff,#fff)] shadow-e1 max-sm:h-[130px] max-sm:rounded-lg">
      <Halftone scene="clouds" className="absolute inset-0 size-full" />
      <output className="absolute right-4 bottom-3.5 left-4 grid max-w-[460px] gap-0.5 rounded-[12px] bg-white/88 px-3.5 py-2.5 shadow-e2 backdrop-blur-sm">
        <b className="text-body-sm font-semibold">Prices are paused for the {pausedFor}</b>
        <span className="text-label text-g-600">
          Stock tokens still trade, with no live price to compare against. Prices move again on Mon 7 Dec, 00:00.
        </span>
      </output>
    </div>
  )
}

export function MarketClosedSection() {
  return (
    <KitSection
      name="Market closed"
      purpose="The market's pill, and the banner while prices are paused."
      source="@bluechip/ui/bluechip/market-status"
      usedIn={["stocks", "home", "shared MarketPill"]}
    >
      <StateSwitch
        label="Banner"
        states={[
          {
            label: "Weekend",
            render: () => (
              <InContext>
                <PausedBanner pausedFor="weekend" />
              </InContext>
            )
          },
          {
            label: "Holiday",
            render: () => (
              <InContext>
                <PausedBanner pausedFor="holiday" />
              </InContext>
            )
          }
        ]}
      />
      <StateSwitch
        label="Market"
        states={[
          { label: "Open", render: () => <Pill state="open" closesAt={FRIDAY_CLOSE} /> },
          { label: "Pre-market", render: () => <Pill state="extended" session="Pre-market" opensAt={MONDAY_OPEN} /> },
          { label: "After hours", render: () => <Pill state="extended" session="After hours" opensAt={MONDAY_OPEN} /> },
          { label: "Overnight", render: () => <Pill state="extended" session="Overnight" opensAt={MONDAY_OPEN} /> },
          { label: "Prices paused", render: () => <Pill state="paused" resumesAt={MONDAY_PRICES} /> }
        ]}
      />
      <UsageNote
        when="The banner only while prices are paused, for a weekend or a holiday."
        props={[
          ["state", "open, extended or paused, from the server's market session (marketPillProps)."],
          ["closesAt, opensAt, resumesAt", "The moment its popover counts to."],
          ["session", "The extended session's name: Pre-market, After hours, Overnight."]
        ]}
        copy={["Say what still works: “Stock tokens still trade”. Never “Market unavailable”."]}
      />
    </KitSection>
  )
}

function Pill(props: ComponentProps<typeof MarketStatus>) {
  return (
    <InContext frame="page" className="flex h-14 items-center justify-between px-4">
      <b className="text-title-3 font-semibold">Stocks</b>
      <MarketStatus {...props} />
    </InContext>
  )
}

interface Run {
  readonly label: string
  readonly status: string
  readonly tone: StatusTone
  readonly node: IconName
  readonly nodeTone: string
  readonly reason: string
  readonly reasonIcon: IconName
}

// One run per `RUN_RESULT`, its mark as `RunEntry`'s timeline draws it.
const RUNS: ReadonlyArray<Run> = [
  {
    label: "Traded",
    status: "Traded",
    tone: "positive",
    node: "check",
    nodeTone: "bg-gain text-white",
    reason: "Bought $50.00 of Apple at $241.18.",
    reasonIcon: "info"
  },
  {
    label: "Partly traded",
    status: "Partly traded",
    tone: "attention",
    node: "check",
    nodeTone: "bg-warn-wash text-warn",
    reason: "Some of its trades filled; the others didn't go through, blocked by Max in one stock.",
    reasonIcon: "shield"
  },
  {
    label: "Blocked",
    status: "Blocked",
    tone: "negative",
    node: "close",
    nodeTone: "bg-loss text-white",
    reason: "Its trades were blocked by Most at once, so nothing was traded.",
    reasonIcon: "shield"
  },
  {
    label: "Nothing traded",
    status: "Nothing traded",
    tone: "neutral",
    node: "minus",
    nodeTone: "bg-g-100 text-g-500",
    reason: "Your mix is within 5% of its target, so there was nothing to rebalance.",
    reasonIcon: "info"
  },
  {
    label: "Trading",
    status: "Trading",
    tone: "pending",
    node: "clock",
    nodeTone: "bg-blue-100 text-blue-deep",
    reason: "Its trade is on its way.",
    reasonIcon: "info"
  },
  {
    label: "Asked you",
    status: "Asked you",
    tone: "pending",
    node: "face-id",
    nodeTone: "bg-blue text-white",
    reason: "Over its $100 limit, so it asked for your approval.",
    reasonIcon: "info"
  },
  {
    label: "Told you",
    status: "Told you",
    tone: "info",
    node: "bell",
    nodeTone: "bg-blue-100 text-blue-deep",
    reason: "Apple fell 5% today, so it told you.",
    reasonIcon: "info"
  },
  {
    label: "Skipped",
    status: "Skipped",
    tone: "neutral",
    node: "minus",
    nodeTone: "bg-g-100 text-g-500",
    reason: "Weekly buyer is paused, so this run was skipped.",
    reasonIcon: "info"
  },
  {
    label: "Switched off",
    status: "Skipped",
    tone: "neutral",
    node: "minus",
    nodeTone: "bg-g-100 text-g-500",
    reason: "bluechip has paused automations for now, so this run was skipped.",
    reasonIcon: "pause"
  },
  {
    label: "Failed",
    status: "Failed",
    tone: "negative",
    node: "warning",
    nodeTone: "bg-[#f5b400] text-ink",
    reason: "We couldn't get a price for Apple, so it didn't run. It tries again next Friday.",
    reasonIcon: "info"
  }
]

export function AutomationRunSection() {
  return (
    <KitSection
      name="Automation run"
      purpose="How each run ended, and why."
      source="@bluechip/ui/bluechip/status-pill"
      usedIn={["automations", "agents"]}
    >
      <StateSwitch
        states={RUNS.map((run) => ({
          label: run.label,
          render: () => (
            <InContext frame="phone">
              <ul className="rounded-lg bg-white shadow-e2">
                <li className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-3.5 px-5 py-4">
                  <span aria-hidden className={cn("mt-px grid size-7 place-items-center rounded-full", run.nodeTone)}>
                    <Icon name={run.node} size={14} />
                  </span>
                  <div className="grid min-w-0 gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <b className="text-[14px] font-semibold tabular-nums">10:00</b>
                      <StatusPill tone={run.tone}>{run.status}</StatusPill>
                    </div>
                    <p className="text-label text-g-700">Every Friday at 10:00, buy $50.00 of Apple</p>
                    <p className="flex items-start gap-1.5 text-label-sm text-g-600">
                      <Icon name={run.reasonIcon} size={14} className="mt-px shrink-0 text-g-400" />
                      {run.reason}
                    </p>
                  </div>
                </li>
              </ul>
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="The journal's words are RUN_RESULT's."
        copy={["A skip before it counts against the day says why: switched off, or its agent paused."]}
      />
    </KitSection>
  )
}

// Every `WaitReason` as `waitNote` words it: the note that tells it, and its own line where the note's is too general.
const WAITS: ReadonlyArray<{
  readonly label: string
  readonly reason: WaitingReason
  readonly detail?: string
  readonly retryAt: string
  readonly gasSetting?: true
}> = [
  {
    label: "Prices paused",
    reason: "prices",
    detail: "Markets are closed, and it waits for them to open.",
    retryAt: "14:30"
  },
  { label: "Prices stale", reason: "prices", detail: "Chainlink's price is too old to trade on.", retryAt: "14:31" },
  { label: "No gas", reason: "gas", detail: "Your account needs a little ETH for gas.", retryAt: "14:35" },
  { label: "Gas price", reason: "gas", retryAt: "14:35" },
  { label: "Gas budget spent", reason: "limit", detail: "This agent has used today's gas budget.", retryAt: "01:00" },
  { label: "Day ending", reason: "dayEnding", retryAt: "01:00" },
  { label: "Base not answering", reason: "chain", retryAt: "14:31" },
  { label: "Cash reserved", reason: "cash", retryAt: "14:32" },
  { label: "Shares reserved", reason: "shares", retryAt: "14:32" },
  { label: "Sponsored gas spent", reason: "sponsoredGas", retryAt: "Tue 1 Dec, 01:00", gasSetting: true }
]

export function WaitingNoteSection() {
  return (
    <KitSection
      name="Waiting note"
      purpose="Why a trade waits instead of going ahead, and when it tries again."
      source="@bluechip/ui/bluechip/waiting-note"
      usedIn={["intents", "activity", "agents", "assistant"]}
    >
      <StateSwitch
        states={WAITS.map((wait) => ({
          label: wait.label,
          render: () => (
            <InContext frame="phone">
              <WaitingNote
                reason={wait.reason}
                retryAt={wait.retryAt}
                {...(wait.detail === undefined ? {} : { detail: wait.detail })}
                {...(wait.gasSetting === undefined ? {} : {
                  action: <Button variant="secondary" size="sm">Change your gas setting</Button>
                })}
              />
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="Where a trade's decision has room; a list's row says it in one line instead."
        props={[
          ["reason", "The note that tells it, from WAIT_WORDS."],
          ["detail", "Its own line, where the note's is too general."],
          ["retryAt", "In your time: 14:30 today, else with its day."],
          ["action", "Change your gas setting, when sponsored gas is what holds it."]
        ]}
        copy={[
          "A wait is never a failure: nothing is lost while it waits.",
          "In one line: Waiting: Base isn't answering right now. It tries again at 14:30."
        ]}
      />
    </KitSection>
  )
}
