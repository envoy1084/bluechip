// The automations page's sections for the list: how they stand, one row, and none yet.
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { useState } from "react"
import { InContext, KitSection, UsageNote } from "../../../kit/Page.tsx"
import { StateSwitch } from "../../../kit/StateSwitch.tsx"
import { AUTOMATIONS, STANDING } from "./examples.ts"
import { AutomationRow, AutomationsOverview } from "./ListRows.tsx"
import { NewAutomationButton, NoAutomations } from "./NoAutomations.tsx"

/** The overview with its attention count switched in place, so the numbers roll. */
function OverviewDemo({ compact = false }: { readonly compact?: boolean }) {
  const [attention, setAttention] = useState(true)

  return (
    <InContext className="grid gap-3">
      <Button size="sm" variant="secondary" className="justify-self-start" onClick={() => setAttention(!attention)}>
        <Icon name={attention ? "check" : "warning"} size={14} />
        {attention ? "Its next run goes through" : "A run fails"}
      </Button>
      <AutomationsOverview attention={attention} compact={compact} />
    </InContext>
  )
}

export function OverviewSection() {
  return (
    <KitSection
      name="Automations overview"
      purpose="How they stand at a glance."
      source="@bluechip/ui/motion/number-roll"
      usedIn={["automations", "agents"]}
    >
      <StateSwitch
        states={[
          { label: "List", render: () => <OverviewDemo /> },
          { label: "On an agent's page", render: () => <OverviewDemo compact /> }
        ]}
      />
      <UsageNote when="Copy" copy={["“4 automations watching for you”, then which needs a look."]} />
    </KitSection>
  )
}

export function RowSection() {
  return (
    <KitSection
      name="Automation row"
      purpose="One automation, its latest runs, and Pause."
      source="@bluechip/ui/bluechip/status-pill"
      usedIn={["automations", "agents"]}
    >
      <StateSwitch
        states={AUTOMATIONS.map((automation) => ({
          label: STANDING[automation.standing].label === "Active" ?
            automation.name :
            STANDING[automation.standing].label,
          render: () => (
            <InContext>
              <ul className="overflow-hidden rounded-lg bg-white shadow-e2 @container">
                <AutomationRow automation={automation} showTrader />
              </ul>
            </InContext>
          )
        }))}
      />
      <UsageNote
        when="Props"
        props={[["showTrader", "Off on an agent's page, where it's the agent's own."]]}
        copy={["One sentence says what it does, stocks behind their chips, amounts in bold."]}
      />
    </KitSection>
  )
}

export function NoAutomationsSection() {
  return (
    <KitSection
      name="No automations"
      purpose="None yet: what can start one."
      source="@bluechip/ui/illustrations/illustration"
      usedIn={["automations", "agents"]}
    >
      <InContext>
        <NoAutomations actions={<NewAutomationButton size="md" />}>
          Trade on a schedule, a price move or the news.
        </NoAutomations>
      </InContext>
    </KitSection>
  )
}
