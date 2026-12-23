// The automations list's overview and rows (`features/automations/components/list/AutomationsOverview.tsx`,
// `AutomationRow.tsx`, `AutomationRows.tsx`): how they stand at a glance, then one row per automation.
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import { NumberRoll } from "@bluechip/ui/motion/number-roll"
import { useState } from "react"
import { WhoChip } from "../agents/parts.tsx"
import { type ExampleAutomation, RUN_RESULT } from "./examples.ts"
import { AutomationSentence, RunStrip, StandingPill, TriggerArt } from "./parts.tsx"

/** Which automations need a look, by name, and how often they ran today: the overview's counts. */
export interface Glance {
  readonly active: number
  readonly paused: number
  readonly needLook: ReadonlyArray<string>
  readonly today: number
}

/** The line under the headline: which need attention, else how often they ran today. */
const detailOf = ({ needLook, today }: Glance): string => {
  if (needLook.length === 1) return `${needLook[0]} needs attention.`
  if (needLook.length > 1) {
    return `${needLook.length} need attention: ${needLook.slice(0, -1).join(", ")} and ${needLook.at(-1)}.`
  }
  if (today === 0) return "Nothing has run yet today."
  return today === 1 ? "They ran once today." : `They ran ${today} times today.`
}

/** How the automations stand: a headline, which need a look, then the counts and today's runs. */
export function AutomationsOverview({ glance }: { readonly glance: Glance }) {
  const attention = glance.needLook.length
  const tiles = [
    { label: "Active", value: glance.active, dot: "bg-gain", warn: false },
    { label: "Paused", value: glance.paused, dot: "bg-g-300", warn: false },
    { label: "Needs attention", value: attention, dot: "bg-[#f5b400]", warn: attention > 0 },
    { label: "Runs today", value: glance.today, dot: "bg-g-500", warn: false }
  ]

  return (
    <section
      aria-label="Overview"
      className="grid items-center gap-5 rounded-lg bg-white p-5 shadow-e2 sm:grid-cols-[auto_minmax(0,1fr)] sm:p-6"
    >
      <Illustration name="bolt" variant="halftone" size={136} animate className="justify-self-center max-sm:hidden" />
      <div className="grid gap-4">
        <div className="grid gap-1">
          <h2 className="text-[22px] leading-[1.2] font-semibold tracking-[-0.025em] text-balance">
            {glance.active === 0 ?
              "Nothing running right now" :
              `${glance.active} ${glance.active === 1 ? "automation" : "automations"} watching for you`}
          </h2>
          <p className={cn("text-body-sm text-pretty", attention > 0 ? "text-warn" : "text-g-600")}>
            {detailOf(glance)}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {tiles.map((tile) => (
            <div
              key={tile.label}
              className={cn(
                "grid gap-1 rounded-md px-3.5 py-3",
                tile.warn ? "bg-warn-wash shadow-[inset_0_0_0_1px_var(--color-warn-line)]" : "surface-well"
              )}
            >
              <dt className="flex items-center gap-1.5 text-label-sm text-g-600">
                <i aria-hidden className={cn("size-2 rounded-full", tile.dot)} />
                {tile.label}
              </dt>
              <dd>
                <NumberRoll
                  value={tile.value}
                  className={cn("text-[24px] leading-none font-semibold tracking-[-0.03em]", tile.warn && "text-warn")}
                />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

/** Who trades on a row: you with Face ID (or just you, for a message), or the agent with its butterfly. */
function Trader({ automation }: { readonly automation: ExampleAutomation }) {
  const { trader } = automation
  if ("agent" in trader) {
    return <WhoChip agent={trader.agent}>{trader.removed === true ? "A removed agent" : undefined}</WhoChip>
  }
  return <WhoChip source="owner">{trader.you === "trades" ? "You, with Face ID" : "You, a message only"}</WhoChip>
}

/** Pause or Resume in one tap; a change that didn't go says so under it. */
function PauseToggle(
  { name, paused, fails, onChange }: {
    readonly name: string
    readonly paused: boolean
    readonly fails: boolean
    readonly onChange: (paused: boolean) => void
  }
) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const toggle = () => {
    setBusy(true)
    setProblem(null)
    setTimeout(() => {
      setBusy(false)
      if (fails) setProblem("We couldn't reach bluechip just now. Nothing changed, so try again.")
      else onChange(!paused)
    }, 700)
  }

  return (
    <span className="grid justify-items-end gap-1">
      <Button
        variant="secondary"
        size="xs"
        loading={busy}
        aria-label={`${paused ? "Resume" : "Pause"} ${name}`}
        onClick={toggle}
      >
        <Icon name={paused ? "play" : "pause"} size={13} />
        {paused ? "Resume" : "Pause"}
      </Button>
      {problem === null
        ? null
        : <span role="alert" className="max-w-[24ch] text-right text-caption text-loss">{problem}</span>}
    </span>
  )
}

/** One automation in a list: its trigger, name and standing, what it does, what it's doing now, its runs, Pause. */
export function AutomationRow(
  { automation, showTrader, pauseFails = false }: {
    readonly automation: ExampleAutomation
    readonly showTrader: boolean
    readonly pauseFails?: boolean
  }
) {
  const [paused, setPaused] = useState(automation.standing === "paused")
  const ended = automation.standing === "expired" || automation.standing === "ended"
  const standing = paused ? "paused" : automation.standing === "paused" ? "active" : automation.standing
  const quiet = standing === "paused" || ended

  return (
    <li
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-3 border-b border-g-100 px-5 py-4 last:border-b-0 sm:grid-cols-[auto_minmax(0,1fr)_auto]",
        "transition-colors duration-fast ease-brand hover:bg-g-50/60",
        standing === "failing" && "bg-[linear-gradient(180deg,#fffcf2,#fff8e1)] hover:bg-warn-wash"
      )}
    >
      <TriggerArt type={automation.trigger} dimmed={quiet} className="mt-0.5" />
      <a
        href="#automation-row"
        className="-m-1 grid min-w-0 gap-1.5 rounded-md p-1 focus-visible:shadow-[0_0_0_2px_var(--color-blue)] focus-visible:outline-none"
      >
        <span className="flex flex-wrap items-center gap-2">
          <b className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{automation.name}</b>
          <StandingPill standing={standing} />
        </span>
        <AutomationSentence
          parts={automation.sentence}
          className={cn("text-label leading-relaxed", quiet ? "text-g-500" : "text-g-700")}
        />
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-label-sm text-g-500">
          {showTrader ? <Trader automation={automation} /> : null}
          <span className="inline-flex items-center gap-1.5">
            <Icon name={paused ? "pause" : automation.now.icon} size={13} className="text-g-400" />
            {paused ? "Paused, nothing runs until you resume it" : automation.now.text}
          </span>
          {automation.lastRan === null ?
            (standing === "active" ? <span>Hasn't run yet</span> : null) :
            (
              <span className="inline-flex items-center gap-1.5">
                Last ran {automation.lastRan.when}
                <StatusPill tone={RUN_RESULT[automation.lastRan.result].tone}>
                  {RUN_RESULT[automation.lastRan.result].label}
                </StatusPill>
              </span>
            )}
        </span>
        {automation.attention === null || paused ?
          null :
          (
            <span className="flex items-start gap-1.5 text-label-sm font-medium text-warn">
              <Icon name="warning" size={14} className="mt-px shrink-0" />
              {automation.attention}
            </span>
          )}
      </a>
      <div className="col-start-2 flex items-center justify-between gap-3 sm:col-start-3 sm:row-start-1 sm:flex-col sm:items-end sm:justify-start">
        {automation.runs.length === 0 ? null : <RunStrip runs={automation.runs} />}
        {ended ?
          null :
          <PauseToggle name={automation.name} paused={paused} fails={pauseFails} onChange={setPaused} />}
      </div>
    </li>
  )
}
