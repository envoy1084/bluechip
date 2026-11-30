// No automations yet (`features/automations/components/list/NoAutomations.tsx`): what they do, every trigger with
// its first example, and the ways to make one.
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import type { ReactNode } from "react"
import { TRIGGERS } from "./examples.ts"
import { TriggerArt } from "./parts.tsx"

/** No automations yet: what they do, every trigger they can start from with its first example, and the ways in. */
export function NoAutomations({ children, actions }: { readonly children: ReactNode; readonly actions?: ReactNode }) {
  return (
    <section
      aria-label="No automations yet"
      className="grid justify-items-center gap-6 rounded-lg bg-white px-5 py-8 text-center shadow-e2 @container"
    >
      <div className="grid justify-items-center gap-2">
        <Illustration name="bolt" variant="halftone" size={150} animate className="-my-2" />
        <h2 className="text-[22px] font-semibold tracking-[-0.025em]">No automations yet</h2>
        <p className="max-w-[52ch] text-body-sm text-pretty text-g-600">{children}</p>
      </div>
      <ul
        aria-label="What can start one"
        className="grid w-full auto-rows-fr gap-2.5 text-left @xl:grid-cols-2 @4xl:grid-cols-3"
      >
        {TRIGGERS.map((trigger) => (
          <li key={trigger.type} className="grid">
            <a
              href="#no-automations"
              className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-md p-3 surface-well transition-shadow duration-fast ease-brand hover:shadow-[inset_0_0_0_1px_var(--color-blue)]"
            >
              <TriggerArt type={trigger.type} />
              <span className="grid gap-0.5">
                <b className="text-[13.5px] font-semibold text-ink">{trigger.title}</b>
                <span className="text-label-sm text-g-600">“{trigger.example}”</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      {actions === undefined ? null : <div className="flex flex-wrap justify-center gap-2">{actions}</div>}
    </section>
  )
}

/** The way to a new automation. */
export function NewAutomationButton({ size = "sm" }: { readonly size?: "xs" | "sm" | "md" }) {
  return (
    <Button size={size} {...(size === "xs" ? { variant: "secondary" as const } : {})}>
      <Icon name="plus" size={size === "md" ? 16 : 14} />New automation
    </Button>
  )
}
