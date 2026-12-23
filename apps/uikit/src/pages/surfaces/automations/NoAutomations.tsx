// No automations yet (`features/automations/components/list/NoAutomations.tsx`): what they do, every trigger with
// its first example, and the ways to make one.
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import type { ReactNode } from "react"
import { TRIGGERS, type TriggerType } from "./examples.ts"
import { TriggerArt } from "./parts.tsx"

const NONE_UNAVAILABLE: Readonly<Partial<Record<TriggerType, string>>> = {}

const CARD = "grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-md p-3 surface-well"

/**
 * No automations yet: what they do, every trigger they can start from with its first example, and the ways in. A
 * trigger nobody who could trade it can run is dimmed, saying why on hover.
 */
export function NoAutomations(
  { title = "No automations yet", children, actions, unavailable = NONE_UNAVAILABLE }: {
    readonly title?: string
    readonly children: ReactNode
    readonly actions?: ReactNode
    readonly unavailable?: Readonly<Partial<Record<TriggerType, string>>>
  }
) {
  return (
    <section
      aria-label={title}
      className="grid justify-items-center gap-6 rounded-lg bg-white px-5 py-8 text-center shadow-e2 sm:px-8"
    >
      <div className="grid justify-items-center gap-2">
        <Illustration name="bolt" variant="halftone" size={150} animate className="-my-2" />
        <h2 className="text-[22px] font-semibold tracking-[-0.025em]">{title}</h2>
        <p className="max-w-[52ch] text-body-sm text-pretty text-g-600">{children}</p>
      </div>
      <ul
        aria-label="What can start one"
        className="grid w-full auto-rows-fr gap-2.5 text-left sm:grid-cols-2 lg:grid-cols-3"
      >
        {TRIGGERS.map((trigger) => {
          const blocked = unavailable[trigger.type]
          const body = (
            <>
              <TriggerArt type={trigger.type} dimmed={blocked !== undefined} />
              <span className="grid gap-0.5">
                <b className="text-[13.5px] font-semibold text-ink">{trigger.title}</b>
                <span className="text-label-sm text-g-600">“{trigger.example}”</span>
              </span>
            </>
          )
          return (
            <li key={trigger.type} className="grid">
              {blocked === undefined ?
                (
                  <a
                    href="#no-automations"
                    className={`${CARD} transition-shadow duration-fast ease-brand hover:shadow-[inset_0_0_0_1px_var(--color-blue)] focus-visible:shadow-[0_0_0_2px_var(--color-blue)] focus-visible:outline-none`}
                  >
                    {body}
                  </a>
                ) :
                <div className={CARD} title={blocked}>{body}</div>}
            </li>
          )
        })}
      </ul>
      {actions === undefined ? null : <div className="flex flex-wrap justify-center gap-2">{actions}</div>}
    </section>
  )
}

/** The way to a new automation, and to asking the assistant for one. */
export function NewAutomationButton({ size = "sm" }: { readonly size?: "xs" | "sm" | "md" }) {
  return (
    <Button size={size} {...(size === "xs" ? { variant: "secondary" as const } : {})}>
      <Icon name="plus" size={14} />New automation
    </Button>
  )
}

export function AskAssistantButton() {
  return (
    <Button variant="secondary">
      <Icon name="chat" size={16} />Ask the assistant
    </Button>
  )
}
