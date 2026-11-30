import { MarketStatus } from "@bluechip/ui/bluechip/market-status"
import { StatusPill, type StatusTone } from "@bluechip/ui/bluechip/status-pill"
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

export function MarketClosedSection() {
  return (
    <KitSection
      name="Market closed"
      purpose="While prices are paused (weekends, holidays) the stocks page says so over night clouds, with when they move again and that the tokens still trade, so a still price doesn't read as a broken one."
      source="@bluechip/ui/bluechip/market-status"
      usedIn={["stocks", "home", "shared MarketPill"]}
    >
      <InContext>
        <div className="relative h-[150px] overflow-hidden rounded-xl bg-[linear-gradient(180deg,#f3f4ff,#fff)] shadow-e1 max-sm:h-[130px] max-sm:rounded-lg">
          <Halftone scene="clouds" className="absolute inset-0 size-full" />
          <output className="absolute right-4 bottom-3.5 left-4 grid max-w-[460px] gap-0.5 rounded-[12px] bg-white/88 px-3.5 py-2.5 shadow-e2 backdrop-blur-sm">
            <b className="text-body-sm font-semibold">Prices are paused for the weekend</b>
            <span className="text-label text-g-600">
              Stock tokens still trade, with no live price to compare against. Prices move again on Mon 7 Dec, 00:00.
            </span>
          </output>
        </div>
      </InContext>
      <StateSwitch
        label="Market"
        states={[
          { label: "Open", render: () => <Pill state="open" closesAt={FRIDAY_CLOSE} /> },
          {
            label: "Extended hours",
            render: () => <Pill state="extended" session="After hours" opensAt={MONDAY_OPEN} />
          },
          { label: "Prices paused", render: () => <Pill state="paused" resumesAt={MONDAY_PRICES} /> },
          { label: "Closed", render: () => <Pill state="closed" opensAt={MONDAY_OPEN} /> },
          { label: "Weekend", render: () => <Pill state="weekend" lastClose={FRIDAY_CLOSE} /> },
          { label: "Halted", render: () => <Pill state="halted" symbol="TSLA" /> }
        ]}
      />
      <UsageNote
        when="The pill sits in the page header of the stocks and trade screens; press it for when the state changes, in New York time and yours. The banner shows only while prices are paused."
        props={[
          ["state", "open, extended, paused, closed, weekend, halted."],
          ["closesAt, opensAt, resumesAt, lastClose", "The moment its popover counts to."],
          ["symbol, session", "The halted stock, the extended session's name."]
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
    label: "Blocked",
    status: "Blocked",
    tone: "negative",
    node: "close",
    nodeTone: "bg-loss text-white",
    reason: "Its trades were blocked by Trade size, so nothing was traded.",
    reasonIcon: "shield"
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
    label: "Nothing traded",
    status: "Nothing traded",
    tone: "neutral",
    node: "minus",
    nodeTone: "bg-g-100 text-g-500",
    reason: "Your mix is within 5% of its target, so there was nothing to rebalance.",
    reasonIcon: "info"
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
      name="An automation's run"
      purpose="Each time an automation fires, its journal says how it ended: traded, blocked by a limit, skipped, nothing to do, or failed, with the reason in a sentence."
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
        when="An automation's journal and the agent's runs. The pill's words are RUN_RESULT's; the mark's colour follows them."
        copy={["A skip before it counts against the day says why: switched off, or its agent paused."]}
      />
    </KitSection>
  )
}
