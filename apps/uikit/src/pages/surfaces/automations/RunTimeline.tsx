// An automation's runs (`features/automations/components/detail/RunTimeline.tsx`, `RunEntry.tsx`, `JudgmentCard.tsx`):
// newest first by day under what comes next, each with what fired it, what it checked, how it ended and its trades.
import { LimitNotice } from "@bluechip/ui/bluechip/limit-notice"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Button } from "@bluechip/ui/components/button"
import { Icon, type IconName } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import type { ReactNode } from "react"
import { DayHeading, Decided } from "../agents/parts.tsx"
import { type ExampleAutomation, RUN_RESULT, type RunResult, type Standing } from "./examples.ts"
import { AutomationSentence } from "./parts.tsx"

const NODE: Readonly<Record<RunResult, { readonly icon: IconName; readonly tone: string }>> = {
  traded: { icon: "check", tone: "bg-gain text-white" },
  partlyTraded: { icon: "check", tone: "bg-warn-wash text-warn" },
  blocked: { icon: "close", tone: "bg-loss text-white" },
  notTraded: { icon: "minus", tone: "bg-g-100 text-g-500" },
  working: { icon: "clock", tone: "bg-blue-100 text-blue-deep" },
  asked: { icon: "face-id", tone: "bg-blue text-white" },
  notified: { icon: "bell", tone: "bg-blue-100 text-blue-deep" },
  skipped: { icon: "minus", tone: "bg-g-100 text-g-500" },
  failed: { icon: "warning", tone: "bg-[#f5b400] text-ink" }
}

/** A model's answer to one condition: yes or no, how sure against how sure it had to be, its reason and the story. */
function JudgmentCard() {
  return (
    <div className="grid gap-2.5 rounded-[12px] bg-white px-3.5 py-3 shadow-[inset_0_0_0_1px_var(--color-g-200)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-label-sm">
          <span className="grid size-6 place-items-center rounded-full bg-blue-50 text-blue">
            <Icon name="sparkline" size={13} />
          </span>
          <b className="font-semibold text-ink">Is it materially bad news?</b>
        </span>
        <StatusPill tone="pending">Yes, 82% sure</StatusPill>
      </div>
      <div className="grid gap-1">
        <div aria-hidden className="relative h-2 rounded-full bg-g-100">
          <div
            className="h-full rounded-full bg-[linear-gradient(180deg,var(--color-blue-hi),var(--color-blue))]"
            style={{ width: "82%" }}
          />
          <i
            aria-hidden
            className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded-full bg-ink/60"
            style={{ left: "70%" }}
          />
        </div>
        <span className="text-caption text-g-500">It needed 70% sure to count.</span>
      </div>
      <p className="text-label-sm text-pretty text-g-700">
        A lower outlook from its largest segment is material for the stock.
      </p>
      <p className="flex items-start gap-1.5 border-t border-g-100 pt-2 text-caption text-g-500">
        <Icon name="news" size={13} className="mt-px shrink-0" />
        <span>Read “AMD cuts its data center outlook”, answered by the assistant</span>
      </p>
    </div>
  )
}

/** A check a run made: held or not, and what it found. */
function Check({ pass, title, reason, children }: {
  readonly pass: boolean
  readonly title: string
  readonly reason?: string
  readonly children?: ReactNode
}) {
  return (
    <li className="grid gap-2 rounded-[12px] px-3 py-2.5 surface-well">
      <span className="grid grid-cols-[20px_minmax(0,1fr)] items-start gap-2 text-label-sm">
        <span
          className={cn(
            "grid size-5 place-items-center rounded-full",
            pass ? "bg-gain-wash text-gain" : "bg-loss-wash text-loss"
          )}
        >
          <Icon name={pass ? "check" : "close"} size={12} label={pass ? "Held" : "Didn't hold"} />
        </span>
        <span>
          <b className="font-semibold text-ink">{title}</b>
          {reason === undefined ? null : <span className="text-g-600">{` ${reason}`}</span>}
        </span>
      </span>
      {children}
    </li>
  )
}

/** One run on the timeline: its mark, the time and how it ended, what fired it, what it checked, its trades. */
function RunEntry(
  { time, result, children }: { readonly time: string; readonly result: RunResult; readonly children: ReactNode }
) {
  const node = NODE[result]
  return (
    <li className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-3.5 px-5 py-4">
      <i aria-hidden className="absolute top-0 bottom-0 left-[33px] w-px bg-g-100" />
      <span
        aria-hidden
        className={cn(
          "relative z-[1] mt-px grid size-7 place-items-center rounded-full shadow-[0_0_0_4px_#fff]",
          node.tone
        )}
      >
        <Icon name={node.icon} size={14} />
      </span>
      <div className="grid min-w-0 gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <b className="text-[14px] font-semibold text-ink tabular-nums">{time}</b>
          <StatusPill tone={RUN_RESULT[result].tone}>{RUN_RESULT[result].label}</StatusPill>
        </div>
        {children}
      </div>
    </li>
  )
}

/** A trade a run proposed, as the intents feature draws it (`IntentLine`). */
function ProposedTrade({ side, title, status, children }: {
  readonly side: "buy" | "sell"
  readonly title: string
  readonly status: { readonly label: string; readonly tone: "positive" | "pending" | "negative" }
  readonly children?: ReactNode
}) {
  return (
    <div className="grid gap-1 rounded-[10px] px-3 py-2.5 surface-well">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2">
          <Icon name={side === "buy" ? "arrow-down-right" : "arrow-up-right"} size={14} />
          <b className="text-label font-semibold text-ink">{title}</b>
          <StatusPill tone={status.tone}>{status.label}</StatusPill>
        </span>
        {status.tone === "pending"
          ? (
            <Button size="xs">
              <Icon name="face-id" size={14} />Review
            </Button>
          )
          : null}
      </div>
      {children}
    </div>
  )
}

/** The timeline under what comes next; an automation that ended shows no next. */
export function RunTimeline({ automation, standing, empty = false, skip }: {
  readonly automation: ExampleAutomation
  readonly standing: Standing
  readonly empty?: boolean
  /** Its latest run skipped before its conditions: by the plan's limit, or a switch bluechip turned off. */
  readonly skip?: "limited" | "switched"
}) {
  const ended = standing === "expired" || standing === "ended"
  const paused = standing === "paused"

  return (
    <section aria-labelledby="runs" className="grid gap-3">
      <div className="grid gap-0.5 px-0.5">
        <h2 id="runs" className="text-[16px] font-semibold tracking-[-0.015em]">Runs</h2>
        <p className="text-label-sm text-g-500">
          Each time it fired: what started it, what it checked, and how it ended.
        </p>
      </div>
      <div className="overflow-hidden rounded-lg bg-white shadow-e2">
        {ended ?
          null :
          (
            <div className="relative grid grid-cols-[28px_minmax(0,1fr)] items-center gap-3.5 border-b border-g-100 bg-[linear-gradient(180deg,#f8f9ff,#f3f5ff)] px-5 py-3.5">
              <span
                aria-hidden
                className={cn(
                  "grid size-7 place-items-center rounded-full border-[1.5px] border-dashed bg-white",
                  paused ? "border-g-300 text-g-500" : "border-blue text-blue"
                )}
              >
                <Icon name={paused ? "pause" : automation.now.icon} size={14} />
              </span>
              <span className="grid gap-0.5">
                <b className="text-[14px] font-semibold text-ink">
                  {paused ? "Paused, nothing runs until you resume it" : automation.now.text}
                </b>
                <span className="text-label-sm text-g-600">
                  {paused
                    ? "Once resumed, it runs when Nvidia falls 10% from its high."
                    : "It runs when Nvidia falls 10% from its high."}
                </span>
              </span>
            </div>
          )}
        {empty || automation.lastRan === null ?
          <p className="px-5 py-5 text-label text-g-600">{ended ? "It ended without running." : "No runs yet."}</p> :
          (
            <>
              <section aria-label="Today">
                <DayHeading>Today</DayHeading>
                <ol className="border-b border-g-100">
                  {skip === undefined ? null : (
                    <RunEntry time="12:40" result="skipped">
                      <AutomationSentence
                        parts={[{ stock: "NVDA", name: "Nvidia" }, " fell ", { amount: "10.6%" }, " from its high"]}
                        className="text-label text-g-700"
                      />
                      {skip === "limited" ?
                        (
                          <LimitNotice
                            title="No more automation runs today"
                            resetsAt="01:00"
                            lift="Plus allows 200 automation runs a day."
                            action={<Button variant="secondary" size="sm">See your plan</Button>}
                          >
                            You've used your 24 automation runs today.
                          </LimitNotice>
                        ) :
                        (
                          <p className="flex items-start gap-1.5 text-label-sm text-g-600">
                            <Icon name="pause" size={14} className="mt-px shrink-0 text-g-400" />
                            bluechip had paused automations, so it didn't run. Prices are being checked.
                          </p>
                        )}
                    </RunEntry>
                  )}
                  <RunEntry time="12:14" result="failed">
                    <AutomationSentence
                      parts={[{ stock: "NVDA", name: "Nvidia" }, " fell ", { amount: "10.2%" }, " from its high of ", {
                        amount: "$196.40"
                      }]}
                      className="text-label text-g-700"
                    />
                    <ul aria-label="Conditions" className="grid gap-2">
                      <Check
                        pass={false}
                        title="Prices fresh"
                        reason="The price feed was more than an hour old, so it didn't trade."
                      />
                    </ul>
                  </RunEntry>
                </ol>
              </section>
              <section aria-label="Tue 25 Nov">
                <DayHeading>Tue 25 Nov</DayHeading>
                <ol>
                  <RunEntry time="15:02" result="traded">
                    <AutomationSentence
                      parts={[{ stock: "NVDA", name: "Nvidia" }, " fell ", { amount: "10.4%" }, " from its high"]}
                      className="text-label text-g-700"
                    />
                    <ul aria-label="Conditions" className="grid gap-2">
                      <Check pass title="Market open" reason="The market was open." />
                      <Check pass title="Judgment">
                        <JudgmentCard />
                      </Check>
                    </ul>
                    <div className="grid gap-1.5">
                      <span className="text-caption font-semibold tracking-[0.02em] text-g-500 uppercase">
                        The trade it proposed
                      </span>
                      <ProposedTrade
                        side="buy"
                        title="Buy $100 of Nvidia"
                        status={{ label: "Filled", tone: "positive" }}
                      >
                        <Decided icon="check-circle" tone="gain">Within its rules, so it sends it itself.</Decided>
                      </ProposedTrade>
                    </div>
                  </RunEntry>
                  <RunEntry time="10:31" result="blocked">
                    <AutomationSentence
                      parts={[{ stock: "NVDA", name: "Nvidia" }, " fell ", { amount: "10.1%" }, " from its high"]}
                      className="text-label text-g-700"
                    />
                    <p className="flex items-start gap-1.5 text-label-sm text-g-600">
                      <Icon name="shield" size={14} className="mt-px shrink-0 text-g-400" />
                      Its trades were blocked by Daily budget, so nothing was traded.
                    </p>
                    <div className="grid gap-1.5">
                      <span className="text-caption font-semibold tracking-[0.02em] text-g-500 uppercase">
                        The trade it proposed
                      </span>
                      <ProposedTrade
                        side="buy"
                        title="Buy $100 of Nvidia"
                        status={{ label: "Blocked", tone: "negative" }}
                      >
                        <Decided icon="stop-sign" tone="loss">Daily budget: it has $40 left of today's $250.</Decided>
                      </ProposedTrade>
                    </div>
                  </RunEntry>
                </ol>
              </section>
            </>
          )}
      </div>
    </section>
  )
}
