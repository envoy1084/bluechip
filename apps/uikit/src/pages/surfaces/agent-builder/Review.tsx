// The new agent's review (`features/agents/components/new/ReviewStep.tsx`): the worst it could do, how long it runs,
// and the automations its template comes with.
import { OrderPreview, OrderPreviewRow } from "@bluechip/ui/bluechip/order-preview"
import { PolicyGroup } from "@bluechip/ui/bluechip/policy-row"
import { WorstCaseCard } from "@bluechip/ui/bluechip/worst-case-card"
import { Switch } from "@bluechip/ui/components/switch"
import { Illustration } from "@bluechip/ui/illustrations/illustration"
import { cn } from "@bluechip/ui/lib/cn"
import { useState } from "react"
import { TEMPLATE_AUTOMATIONS } from "./examples.ts"

/** The most it could do on its worst day, from its policies, its money cap first. */
export function WorstCase() {
  return (
    <WorstCaseCard>
      At worst it spends <b>$250</b> a day, <b>$100</b> a trade, in{" "}
      <b>12 trades</b>, only in Nvidia, Apple, Microsoft and AMD. It can never move money out.
    </WorstCaseCard>
  )
}

/** How long it runs, when it asks you, and that you can pause it. */
export function Facts() {
  return (
    <OrderPreview>
      <OrderPreviewRow label="Runs for">90 days, until 28 Feb</OrderPreviewRow>
      <OrderPreviewRow label="Asks you">Before trades over $100</OrderPreviewRow>
      <OrderPreviewRow label="You can">Pause it any time, instantly</OrderPreviewRow>
    </OrderPreview>
  )
}

/** The automations its template comes with: each in a sentence, kept with its switch, changed in the editor. */
export function TemplateAutomations() {
  const [kept, setKept] = useState<ReadonlyArray<boolean>>(TEMPLATE_AUTOMATIONS.map((automation) => automation.kept))

  return (
    <PolicyGroup
      title="Automations"
      media={<Illustration name="bolt" size={40} className="shrink-0" />}
      description="They start once it's live."
    >
      <ul>
        {TEMPLATE_AUTOMATIONS.map((automation, index) => (
          <li
            key={automation.name}
            className="flex items-center gap-3 border-b border-g-100 px-[18px] py-3.5 last:border-b-0"
          >
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className={cn("text-[14px] font-semibold text-ink", !kept[index] && "font-medium text-g-500")}>
                {automation.name}
              </span>
              <span className="text-label text-g-500">{automation.sentence}</span>
            </span>
            <Switch
              checked={kept[index] ?? false}
              aria-label={`Keep ${automation.name}`}
              onCheckedChange={(on) => setKept((now) => now.map((was, at) => at === index ? on : was))}
            />
          </li>
        ))}
      </ul>
    </PolicyGroup>
  )
}
