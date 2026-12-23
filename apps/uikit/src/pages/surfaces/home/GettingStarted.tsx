// Getting started on home (`features/home/components/GettingStarted.tsx`): three first steps, how many are done, and
// the next one with its button, which ticks it here. `welcome` greets someone who has nothing yet.
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import { useState } from "react"
import { opens } from "../money/opens.ts"
import type { Step } from "./examples.ts"

function StepRow({ step, index, next, onDone }: {
  readonly step: Step
  readonly index: number
  readonly next: boolean
  readonly onDone: () => void
}) {
  return (
    <li
      className={cn("grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2.5 px-4 py-3", next && "bg-g-50")}
    >
      <span
        aria-hidden
        className={cn(
          "mt-px grid size-6 place-items-center rounded-full text-label-sm font-semibold tabular-nums",
          step.done ?
            "bg-gain text-white" :
            next ?
            "bg-white text-ink shadow-[inset_0_0_0_1.5px_var(--color-ink)]" :
            "bg-white text-g-500 shadow-[inset_0_0_0_1px_var(--color-g-200)]"
        )}
      >
        {step.done ? <Icon name="check" size={13} /> : index + 1}
      </span>
      <span className="grid min-w-0 gap-0.5">
        <span className={cn("text-body-sm font-semibold", step.done && "text-g-500 line-through decoration-g-300")}>
          {step.title}
          <span className="sr-only">{step.done ? ", done" : next ? ", next" : ""}</span>
        </span>
        {next ? <span className="text-label-sm text-pretty text-g-600">{step.detail}</span> : null}
      </span>
      {next ?
        (
          <span className="col-start-2 justify-self-start">
            <Button size="sm" onClick={onDone}>
              {step.action.icon === undefined ? null : <Icon name={step.action.icon} size={14} />}
              {step.action.label}
            </Button>
          </span>
        ) :
        null}
    </li>
  )
}

export function GettingStarted({ steps: start, welcome: greeting }: {
  readonly steps: ReadonlyArray<Step>
  readonly welcome: boolean
}) {
  const [steps, setSteps] = useState(start)
  const welcome = greeting && steps.every((step) => !step.done)
  const next = steps.find((step) => !step.done)
  const done = steps.filter((step) => step.done).length
  const left = steps.length - done

  return (
    <section
      aria-label="Getting started"
      className="grid overflow-hidden rounded-lg bg-white shadow-e2 motion-safe:animate-slide-up"
    >
      <div
        className={cn(
          "grid items-center gap-x-5 gap-y-3 border-b border-g-100 px-5 py-[18px]",
          welcome ? "sm:grid-cols-[auto_minmax(0,1fr)]" : "grid-cols-[auto_minmax(0,1fr)]"
        )}
      >
        {welcome ?
          <Illustration name="butterfly" variant="halftone" size={128} animate className="max-sm:hidden" /> :
          <Illustration name="seedling" size={40} />}
        <div className="grid gap-2.5">
          <div className="grid gap-1">
            <h2 className="text-[19px] leading-tight font-semibold tracking-[-0.025em] text-balance">
              {welcome ? "Welcome to bluechip" : left === 1 ? "One step left" : "Getting started"}
            </h2>
            <p className="text-body-sm text-pretty text-g-600">
              {welcome ?
                "Three steps and you're set: cash in, an agent that trades inside limits you lock, and its first trade." :
                `${done} of ${steps.length} done. Each step takes a minute or two.`}
            </p>
          </div>
          <div
            // One segment per step can't be drawn by a native <progress>, so a div carries the role.
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
            role="progressbar"
            aria-label="Steps done"
            aria-valuemin={0}
            aria-valuemax={steps.length}
            aria-valuenow={done}
            aria-valuetext={`${done} of ${steps.length} done`}
            className="flex gap-1"
          >
            {steps.map((step) => (
              <i
                key={step.id}
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-colors duration-slow ease-brand",
                  step.done ? "bg-gain" : "bg-g-100"
                )}
              />
            ))}
          </div>
        </div>
      </div>

      <ol className="grid divide-y divide-g-100">
        {steps.map((step, index) => (
          <StepRow
            key={step.id}
            step={step}
            index={index}
            next={step === next}
            onDone={() => setSteps(steps.map((each) => each === step ? { ...each, done: true } : each))}
          />
        ))}
      </ol>

      {welcome ?
        (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-g-100 px-5 py-3 text-label-sm text-g-500">
            <span>Not sure where to start? The assistant can walk you through it.</span>
            <Button variant="ghost" size="sm" onClick={opens("the assistant")}>
              <Icon name="chat" size={14} />Ask the assistant
            </Button>
          </div>
        ) :
        null}
    </section>
  )
}
