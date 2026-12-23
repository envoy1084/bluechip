// The top of one automation's page (`features/automations/components/detail/AutomationHero.tsx`,
// `EditAutomationSheet.tsx`): what it does, who trades, Pause, Edit and Delete, then its facts.
import { AgentAvatar } from "@bluechip/ui/bluechip/agent-avatar"
import { AgentStatus } from "@bluechip/ui/bluechip/agent-status"
import { StatGrid, StatTile } from "@bluechip/ui/bluechip/stat-tile"
import { StatusPill } from "@bluechip/ui/bluechip/status-pill"
import { Alert, AlertDescription } from "@bluechip/ui/components/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogIcon,
  AlertDialogTitle,
  AlertDialogTrigger
} from "@bluechip/ui/components/alert-dialog"
import { Button } from "@bluechip/ui/components/button"
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger
} from "@bluechip/ui/components/sheet"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { AutomationEditor } from "./Editor.tsx"
import { type ExampleAutomation, RUN_RESULT, type Standing } from "./examples.ts"
import { AutomationSentence, SettingsChips, StandingPill, TriggerArt } from "./parts.tsx"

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
  if (trader.removed === true) {
    return (
      <span className="flex flex-wrap items-center gap-2.5 text-label text-g-600">
        <AgentAvatar seed={trader.agent.id} size="md" removed />
        <span>Through an agent that's gone</span>
      </span>
    )
  }
  return (
    <span className="flex flex-wrap items-center gap-2.5 text-label text-g-600">
      <AgentAvatar seed={trader.agent.id} size="md" />
      <span>
        Through <a href="#automation-hero" className="font-semibold text-blue">{trader.agent.name}</a>, inside its rules
      </span>
      <AgentStatus state="active" />
    </span>
  )
}

const CREATED_BY = { owner: "You set it up", assistant: "Set up in a chat", template: "Came with its agent" } as const

/** The top of the page: the trigger in halftone, where it stands, what it does, who trades, then its facts. */
export function AutomationHero(
  { automation, standing: initial, changeFails = false }: {
    readonly automation: ExampleAutomation
    readonly standing: Standing
    /** Pause, Resume and Delete don't go, and say why. */
    readonly changeFails?: boolean
  }
) {
  const [standing, setStanding] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const ended = standing === "expired" || standing === "ended"
  const attention = standing === "paused" || ended ? null : automation.attention
  const paused = standing === "paused"

  const change = (next: () => void) => {
    setBusy(true)
    setProblem(null)
    setTimeout(() => {
      setBusy(false)
      if (changeFails) setProblem("We couldn't reach bluechip just now. Nothing changed, so try again.")
      else next()
    }, 700)
  }

  return (
    <section aria-label="What it does" className="overflow-hidden rounded-lg bg-white shadow-e2">
      <div className="grid gap-5 p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:p-6">
        <TriggerArt
          type={automation.trigger}
          size="hero"
          dimmed={paused || ended}
          className="max-sm:justify-self-center"
        />
        <div className="grid min-w-0 content-start gap-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <StandingPill standing={standing} />
            <StatusPill tone="info" icon="zap">{automation.triggerTitle}</StatusPill>
          </div>
          <p className="text-[20px] leading-[1.4] font-semibold tracking-[-0.02em] text-ink sm:text-[22px]">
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
          <div className="flex flex-wrap items-center gap-2">
            {ended ? null : paused ?
              (
                <Button size="sm" loading={busy} onClick={() => change(() => setStanding("active"))}>
                  <Icon name="play" size={14} />Resume
                </Button>
              ) :
              (
                <Button
                  variant="secondary"
                  size="sm"
                  loading={busy}
                  onClick={() => change(() => setStanding("paused"))}
                >
                  <Icon name="pause" size={14} />Pause
                </Button>
              )}
            {ended ? null : <EditSheet name={automation.name} />}
            <AlertDialog>
              <AlertDialogTrigger
                render={<Button variant="ghost" size="sm" className="text-loss hover:bg-loss-wash hover:text-loss" />}
              >
                <Icon name="trash" size={14} />Delete
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogIcon name="trash" />
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete “{automation.name}”?</AlertDialogTitle>
                  <AlertDialogDescription>
                    {ended ?
                      "It goes from your automations. Its trades stay in your activity." :
                      "It stops at once and won't run again. Trades it already proposed stay as they are."}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="flex-nowrap items-start max-[480px]:*:flex-none">
                  <AlertDialogCancel className="shrink-0">Keep it</AlertDialogCancel>
                  <AlertDialogAction className="min-w-0 flex-1" onClick={() => change(() => {})}>
                    Delete automation
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
          {problem === null ? null : (
            <Alert variant="destructive">
              <AlertDescription>{problem}</AlertDescription>
            </Alert>
          )}
        </div>
      </div>
      <div className="grid gap-4 border-t border-g-100 bg-g-50/50 px-5 py-4 sm:px-6">
        <StatGrid>
          {automation.lastRan === null ?
            <StatTile label="Ran" value="Not yet" /> :
            <StatTile label="Ran" value="5 times" detail="3 traded, 1 blocked, 1 failed" />}
          <StatTile
            label="Last ran"
            value={automation.lastRan?.when ?? "Never"}
            {...(automation.lastRan === null ? {} : { detail: RUN_RESULT[automation.lastRan.result].label })}
          />
          {standing !== "active" && standing !== "failing" ? null : automation.nextRun === undefined ?
            <StatTile label="Runs" value="On its trigger" detail={automation.now.text} /> :
            <StatTile label="Next run" value={automation.nextRun.at} detail={automation.nextRun.until} />}
          <StatTile label="Set up" value="3 Nov" detail={CREATED_BY[automation.createdBy ?? "owner"]} />
        </StatGrid>
        <SettingsChips />
      </div>
    </section>
  )
}

/** Editing on the automation's page: the editor in one column, in a sheet over the page. */
function EditSheet({ name }: { readonly name: string }) {
  const [open, setOpen] = useState(false)

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="secondary" size="sm" />}>
        <Icon name="edit" size={14} />Edit
      </SheetTrigger>
      <SheetContent className="w-[min(640px,100vw)]">
        <SheetHeader>
          <SheetTitle>Edit {name}</SheetTitle>
          <SheetDescription>Changes count from its next run.</SheetDescription>
        </SheetHeader>
        <SheetBody className="bg-canvas px-4 pb-4 sm:px-6">
          <AutomationEditor reading="ready" saveLabel="Save changes" onSaved={() => setOpen(false)} />
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}
