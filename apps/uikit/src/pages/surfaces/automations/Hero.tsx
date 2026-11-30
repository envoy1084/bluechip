// One automation's page parts (`features/automations/components/detail/`): its hero with Pause, Edit and Delete, the
// edit sheet, and what its runs came to.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { AgentStatus } from "@bluechip/ui/bluechip/agent-status"
import { StatGrid, StatTile } from "@bluechip/ui/bluechip/stat-tile"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Button } from "@bluechip/ui/components/button"
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from "@bluechip/ui/components/sheet"
import { TextMorph } from "@bluechip/ui/components/text-morph"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration, type IllustrationName } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import { type ReactNode, useState } from "react"
import { AutomationEditor } from "./Editor.tsx"
import { type ExampleAutomation, RUN_RESULT, type RunResult, type Standing } from "./examples.ts"
import { AutomationSentence, RESULT_MARK, SettingsChips, StandingPill, TriggerArt } from "./parts.tsx"

/** Who trades: you with Face ID (or just you, told), or the agent with its avatar, a link to it and its state. */
function Trader({ automation }: { readonly automation: ExampleAutomation }) {
  const { trader } = automation
  if ("you" in trader) {
    return (
      <span className="flex items-center gap-2.5 text-label text-g-600">
        <span className="grid size-[34px] place-items-center rounded-md bg-[linear-gradient(180deg,#f4f7ff,#e8eeff)] text-blue shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgba(10,11,13,.08)]">
          <Icon name={trader.you === "trades" ? "face-id" : "bell"} size={18} />
        </span>
        {trader.you === "trades" ?
          (
            <span>
              <b className="font-semibold text-ink">You</b>, with Face ID for each trade
            </span>
          ) :
          (
            <span>
              <b className="font-semibold text-ink">You</b> get a message, and nothing is traded
            </span>
          )}
      </span>
    )
  }
  return (
    <span className="flex flex-wrap items-center gap-2.5 text-label text-g-600">
      <AgentAvatar agentId={trader.agent.id} size="md" />
      <span>
        Through <a href="#automation-hero" className="font-semibold text-blue">{trader.agent.name}</a>, inside its rules
      </span>
      <AgentStatus state="active" />
    </span>
  )
}

/** The top of the page: the trigger in halftone, where it stands, what it does, who trades, then its facts. */
export function AutomationHero(
  { automation, standing: initial }: { readonly automation: ExampleAutomation; readonly standing: Standing }
) {
  const [standing, setStanding] = useState(initial)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState<"no" | "asking" | "deleted">("no")
  const ended = standing === "expired" || standing === "ended"
  const attention = standing === "failing" ? automation.attention : null

  if (deleting === "deleted") {
    return (
      <section className="grid justify-items-start gap-2 rounded-lg bg-white p-5 shadow-e2">
        <b className="text-[15px] font-semibold">{automation.name} was deleted</b>
        <p className="text-label text-g-600">It won't run again. Trades it already made stay.</p>
        <Button variant="secondary" size="sm" onClick={() => setDeleting("no")}>Undo</Button>
      </section>
    )
  }

  return (
    <div className="@container">
      <section aria-label="What it does" className="overflow-hidden rounded-lg bg-white shadow-e2">
        <div className="grid gap-5 p-5 @xl:grid-cols-[auto_minmax(0,1fr)] @xl:p-6">
          <TriggerArt
            type={automation.trigger}
            size="hero"
            dimmed={standing === "paused" || ended}
            className="@max-xl:justify-self-center"
          />
          <div className="grid min-w-0 content-start gap-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <StandingPill standing={standing} />
              <StatusPill tone="info" icon="zap">{automation.triggerTitle}</StatusPill>
            </div>
            <p className="text-[20px] leading-[1.4] font-semibold tracking-[-0.02em] text-ink @xl:text-[22px]">
              <AutomationSentence parts={automation.sentence} className="[&_b]:text-blue-deep" />
            </p>
            <Trader automation={automation} />
            {attention === null ?
              null :
              (
                <p className="flex items-start gap-2 rounded-md bg-warn-wash px-3 py-2.5 text-label-sm font-medium text-warn shadow-[inset_0_0_0_1px_var(--color-warn-line)]">
                  <Icon name="warning" size={15} className="mt-px shrink-0" />
                  <span>{attention}</span>
                </p>
              )}
            {deleting === "asking" ?
              (
                <div className="grid gap-2 rounded-md bg-loss-wash p-3 shadow-[inset_0_0_0_1px_var(--color-loss-line)]">
                  <span className="text-label font-semibold">Delete {automation.name}?</span>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setDeleting("no")}>Keep it</Button>
                    <Button variant="danger" size="sm" onClick={() => setDeleting("deleted")}>Delete</Button>
                  </div>
                </div>
              ) :
              (
                <div className="flex flex-wrap items-center gap-2">
                  {ended ? null : (
                    <Button
                      variant={standing === "paused" ? "primary" : "secondary"}
                      size="sm"
                      onClick={() => setStanding(standing === "paused" ? "active" : "paused")}
                    >
                      <Icon name={standing === "paused" ? "play" : "pause"} size={14} />
                      <TextMorph>{standing === "paused" ? "Resume" : "Pause"}</TextMorph>
                    </Button>
                  )}
                  {ended ? null : (
                    <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                      <Icon name="edit" size={14} />Edit
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-loss hover:bg-loss-wash hover:text-loss"
                    onClick={() => setDeleting("asking")}
                  >
                    <Icon name="trash" size={14} />Delete
                  </Button>
                </div>
              )}
          </div>
        </div>
        <div className="grid gap-4 border-t border-g-100 bg-g-50/50 px-5 py-4 @xl:px-6">
          <StatGrid>
            <StatTile label="Ran" value="5 times" detail="3 traded, 1 blocked, 1 failed" />
            <StatTile
              label="Last ran"
              value={automation.lastRan?.when ?? "Never"}
              {...(automation.lastRan === null ? {} : { detail: RUN_RESULT[automation.lastRan.result].label })}
            />
            {standing === "active" || standing === "failing"
              ? <StatTile label="Runs" value="On its trigger" detail={automation.now.text} />
              : null}
            <StatTile label="Set up" value="3 Nov" detail="By you" />
          </StatGrid>
          <SettingsChips />
        </div>
      </section>
      <EditSheet name={automation.name} open={editing} onOpenChange={setEditing} />
    </div>
  )
}

/** Editing on the automation's page: the editor in one column, in a sheet over the page. */
function EditSheet({ name, open, onOpenChange }: {
  readonly name: string
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[min(560px,94vw)]">
        <SheetHeader>
          <SheetTitle>Edit {name}</SheetTitle>
          <SheetDescription>Changes count from its next run.</SheetDescription>
        </SheetHeader>
        <SheetBody>
          <AutomationEditor reading="ready" saveLabel="Save changes" onSaved={() => onOpenChange(false)} />
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}

/** A results card: an illustration, a title and what it's about, then its body. */
function Panel({ illustration, title, sub, children }: {
  readonly illustration: IllustrationName
  readonly title: string
  readonly sub: string
  readonly children: ReactNode
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-4 rounded-lg bg-white p-5 shadow-e2">
      <header className="flex items-center gap-3">
        <Illustration name={illustration} size={40} label="" aria-hidden className="shrink-0" />
        <div className="grid gap-0.5">
          <h3 className="text-[14.5px] font-semibold tracking-[-0.01em]">{title}</h3>
          <p className="text-label-sm text-g-500">{sub}</p>
        </div>
      </header>
      {children}
    </section>
  )
}

const OUTCOMES: ReadonlyArray<readonly [RunResult, number]> = [["traded", 3], ["blocked", 1], ["failed", 1]]

/** What its runs came to, from the ledger: how they ended, the money moved, and what its sales locked in. */
export function ResultsSection() {
  return (
    <section aria-labelledby="automation-results" className="grid gap-3 @container">
      <div className="grid gap-0.5 px-0.5">
        <h2 id="automation-results" className="text-[16px] font-semibold tracking-[-0.015em]">Results</h2>
        <p className="text-label-sm text-g-500">From the ledger.</p>
      </div>
      <div className="grid gap-4 @3xl:grid-cols-3">
        <Panel illustration="bolt" title="How its runs ended" sub="5 runs in all">
          <div aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-g-100">
            {OUTCOMES.map(([result, count]) => (
              <div
                key={result}
                className={cn("h-full first:rounded-l-full last:rounded-r-full", RESULT_MARK[result])}
                style={{ flexGrow: count }}
              />
            ))}
          </div>
          <ul className="grid gap-2">
            {OUTCOMES.map(([result, count]) => (
              <li key={result} className="flex items-center justify-between gap-3 text-[13.5px]">
                <span className="flex items-center gap-2 text-g-700">
                  <i aria-hidden className={cn("size-2 rounded-full", RESULT_MARK[result])} />
                  {RUN_RESULT[result].label}
                </span>
                <b className="font-semibold tabular-nums">{count}</b>
              </li>
            ))}
          </ul>
          <p className="mt-auto border-t border-g-100 pt-3 text-label-sm text-g-600">
            It ran 5 times: 3 traded, 1 blocked, 1 failed.
          </p>
        </Panel>
        <Panel illustration="coins" title="Money moved" sub="Through its runs' trades">
          {[["Bought", "$300.00", 1, "bg-blue"], ["Sold", "$0.00", 0, "bg-g-400"]].map((
            [label, value, share, tone]
          ) => (
            <div key={String(label)} className="grid gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex items-center gap-2 text-[13.5px] text-g-700">
                  <i aria-hidden className={cn("size-2 rounded-full", String(tone))} />
                  {label}
                </span>
                <b className="text-[13.5px] font-semibold tabular-nums">{value}</b>
              </div>
              <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-g-100">
                <div className={cn("h-full rounded-full", String(tone))} style={{ width: `${Number(share) * 100}%` }} />
              </div>
            </div>
          ))}
          <p className="mt-auto border-t border-g-100 pt-3 text-label-sm text-g-600">
            $300.00 more put into stocks than taken out.
          </p>
        </Panel>
        <Panel illustration="chart" title="Realised" sub="From what its trades sold">
          <b className="text-[26px] leading-none font-semibold tracking-[-0.03em] tabular-nums">$0.00</b>
          <p className="mt-auto border-t border-g-100 pt-3 text-label-sm text-g-600">
            Nothing sold yet, so nothing is locked in.
          </p>
        </Panel>
      </div>
    </section>
  )
}
