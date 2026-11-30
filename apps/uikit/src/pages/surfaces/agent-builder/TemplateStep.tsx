// The new agent flow's frame and first step (`features/agents/components/new/NewAgentShell.tsx`, `TemplateStep.tsx`):
// where it is in the three steps, and what the agent should do: a template, one you saved, or from scratch.
import { FlowSteps } from "@bluechip/ui/bluechip/flow-steps"
import { Button } from "@bluechip/ui/components/button"
import { RadioCard, RadioGroup } from "@bluechip/ui/components/radio-group"
import { SkeletonBlock } from "@bluechip/ui/components/skeleton"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import { type ReactNode, useId, useState } from "react"
import { AppScreen, LoadProblem } from "../agents/frame.tsx"
import { type Origin, ORIGINS } from "./examples.ts"

export const NEW_AGENT_STEPS = ["Start", "Rules", "Review"] as const

/** The new agent page: where it is in the three steps (none once it's locking), then the step. */
export function NewAgentShell({ step, phone = false, children }: {
  readonly step: (typeof NEW_AGENT_STEPS)[number] | null
  readonly phone?: boolean
  readonly children: ReactNode
}) {
  return (
    <AppScreen title="New agent" width="wide" phone={phone}>
      {step === null ?
        null :
        <FlowSteps steps={NEW_AGENT_STEPS} current={NEW_AGENT_STEPS.indexOf(step)} className="-mt-1 max-w-[360px]" />}
      {children}
    </AppScreen>
  )
}

/** The way back and the way on, under every step in the same place: back on the left, on on the right. */
export function StepFoot({ className, children }: { readonly className?: string; readonly children: ReactNode }) {
  return <div className={cn("flex flex-wrap items-center justify-between gap-2.5 pt-2", className)}>{children}</div>
}

/** One starting point as a card: its picture, title, how it trades and what it does. */
export function TemplateCard({ origin }: { readonly origin: Origin }) {
  const id = useId()
  return (
    <RadioCard value={origin.value} aria-label={origin.title} aria-describedby={id} className="min-w-0 gap-3.5">
      <span
        aria-hidden
        className="grid size-14 shrink-0 place-items-center rounded-[14px] bg-[linear-gradient(180deg,#f7f8fa,#eef0f3)] shadow-[inset_0_0_0_1px_rgba(10,11,13,.05)] group-data-checked/radio-card:bg-[linear-gradient(180deg,#eef1ff,#e3e8ff)]"
      >
        <Illustration name={origin.illustration} size={40} />
      </span>
      <span className="grid min-w-0 flex-1 justify-items-start gap-1">
        <span className="flex flex-wrap items-baseline gap-x-2">
          <b className="text-body-sm font-semibold">{origin.title}</b>
          <span className="text-caption font-medium text-g-500">{origin.tag}</span>
        </span>
        <span id={id} className="text-label text-g-500">{origin.summary}</span>
      </span>
    </RadioCard>
  )
}

/** The saved templates' state below the built-ins: loaded with them, still loading, or not loaded. */
export type SavedState = "loaded" | "loading" | "error"

/** Step one: start from a built-in template, one you saved, or from scratch. */
export function TemplateStep({ saved = "loaded", onContinue }: {
  readonly saved?: SavedState
  readonly onContinue?: () => void
}) {
  const [picked, setPicked] = useState("stockPicker")
  const shown = ORIGINS.filter((origin) => saved === "loaded" || origin.saved !== true)
  const isSaved = ORIGINS.find((origin) => origin.value === picked)?.saved === true

  return (
    <div className="grid gap-[18px]">
      <div className="grid gap-1.5">
        <h2 className="text-2xl font-semibold tracking-[-0.03em]">What should your agent do?</h2>
        <p className="max-w-[60ch] text-[15px] text-g-600">
          Pick a starting point. You set its rules next, and it does nothing until you lock them.
        </p>
      </div>

      <RadioGroup
        aria-label="Agent templates"
        value={picked}
        onValueChange={(value) => setPicked(String(value))}
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
      >
        {shown.map((origin) => <TemplateCard key={origin.value} origin={origin} />)}
      </RadioGroup>

      {saved === "loading" ? <SkeletonBlock aria-busy className="h-[86px] w-full rounded-lg sm:w-1/2" /> : null}
      {saved === "error" ? <LoadProblem what="your saved templates" size="sm" /> : null}

      <StepFoot>
        <Button variant="ghost">Cancel</Button>
        <div className="flex flex-wrap items-center gap-2">
          {isSaved ?
            (
              <Button variant="ghost" className="text-loss hover:bg-loss-wash hover:text-loss">
                <Icon name="trash" size={16} />Delete template
              </Button>
            ) :
            null}
          <Button onClick={onContinue}>
            Continue<Icon name="arrow-right" size={16} />
          </Button>
        </div>
      </StepFoot>
    </div>
  )
}
