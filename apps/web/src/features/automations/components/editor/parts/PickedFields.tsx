import { Icon } from "@bluechip/ui/icons/icon"
import type { ReactNode } from "react"
import { catalogEntry } from "../../../model/drafts.ts"
import { PartProblem } from "../PartProblem.tsx"

/** The picked trigger or action set up under its tiles: what it does, what's wrong with it, then its fields. */
export function PickedFields(
  { kind, type, problem, children }: Readonly<{
    kind: "trigger" | "action"
    type: string
    problem: string | undefined
    children: ReactNode
  }>
) {
  const { title, summary } = catalogEntry(kind, type)

  return (
    <div className="-mx-[18px] grid gap-4 border-t border-g-100 px-[18px] pt-4">
      <p className="flex items-start gap-2 text-label text-g-600">
        <Icon name="info" size={15} className="mt-0.5 shrink-0 text-blue" />
        <span>
          <b className="font-semibold text-ink">{title}.</b> {summary}
        </span>
      </p>
      <PartProblem message={problem} />
      {children}
    </div>
  )
}
